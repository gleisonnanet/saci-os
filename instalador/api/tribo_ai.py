"""Account-scoped shortcuts and CPU-only inference. Never execute generated code."""
import json, re, shutil, sqlite3, threading, time, unicodedata
from datetime import datetime
from pathlib import Path
from typing import Literal
from urllib.request import Request as HttpRequest, urlopen
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel, Field
from store import check_local

router = APIRouter(prefix='/api/ai', tags=['Chat Tribo'])
ROOT = Path('/home/tribo/ai/private')
busy = threading.Lock()
zones = {'local': None, 'Lisboa':'Europe/Lisbon', 'Tokyo':'Asia/Tokyo',
         'São Paulo':'America/Sao_Paulo', 'London':'Europe/London', 'Madrid':'Europe/Madrid'}
tools = ['clock','storage','uptime']
schema = dict(type='object', additionalProperties=False, required=['action','city','answer'],
              properties=dict(action=dict(type='string', enum=tools+['chat']),
                              city=dict(type='string', enum=list(zones)), answer=dict(type='string')))
shape = dict(schema, properties={k:v for k,v in schema['properties'].items() if k!='answer'},required=['action','city'])
prompt = 'Route only. clock=current time, storage=available disk space, uptime=time since computer started, chat=anything else. city=local unless asking clock in a named city. /no_think'


MODEL_NAMES = {'qwen': 'Qwen3', 'lfm2': 'LFM2'}
MODEL_PORTS = {'qwen': 18091, 'lfm2': 18092}


def completion_url(model):
    return f'http://127.0.0.1:{MODEL_PORTS[model]}/v1/chat/completions'


class Turn(BaseModel):
    model: Literal['qwen', 'lfm2'] = 'qwen'
    text: str = Field(min_length=1, max_length=600)
    language: Literal['pt','en','es'] = 'pt'
    history: list[dict[str,str]] = Field(default_factory=list, max_length=6)


class Lesson(BaseModel):
    text: str = Field(min_length=1, max_length=160)
    action: Literal['clock','storage','uptime','forget']


def account(request):
    check_local(request)
    return getattr(request.state,'tribo_admin','') or Path('/etc/saci-session-user').read_text().strip()


def key(text):
    return ' '.join(re.findall(r'\w+',unicodedata.normalize('NFC',text.casefold())))


def memory(user, text, action=None):
    if not ROOT.is_dir():
        raise HTTPException(503,"Chat local ainda não configurado neste equipamento.")
    phrase = key(text)
    if not phrase:
        raise HTTPException(422,'Mensagem vazia')
    with sqlite3.connect(ROOT/'memory.sqlite') as db:
        db.execute('CREATE TABLE IF NOT EXISTS lessons(owner TEXT, phrase TEXT, action TEXT, PRIMARY KEY(owner,phrase))')
        if action == 'forget':
            db.execute('DELETE FROM lessons WHERE owner=? AND phrase=?',(user,phrase))
        elif action:
            db.execute('INSERT OR REPLACE INTO lessons VALUES(?,?,?)',(user,phrase,action))
        row = db.execute('SELECT action FROM lessons WHERE owner=? AND phrase=?',(user,phrase)).fetchone()
        return row[0] if row else None


@router.post('/learn')
def teach(request: Request, lesson: Lesson):
    return {'action': memory(account(request), lesson.text, lesson.action)}


def completion(messages, routing, model="qwen"):
    body = dict(messages=messages, temperature=0, max_tokens=60 if routing else 140,
                chat_template_kwargs={'enable_thinking':False})
    if routing:
        body['response_format'] = {'type':'json_object','schema':shape}
    token = Path('/usr/local/etc/tribo-ai.key').read_text().strip()
    req = HttpRequest(completion_url(model),json.dumps(body).encode(),
                      {'Content-Type':'application/json','Authorization':'Bearer '+token})
    if not busy.acquire(timeout=0.1):
        raise HTTPException(429,'Modelo ocupado')
    try:
        with urlopen(req,timeout=55) as response:
            result = json.load(response)
        return result['choices'][0]['message']['content'], result['usage'], result.get('timings',{}).get('predicted_per_second')
    except (OSError,ValueError,KeyError,IndexError,TypeError):
        raise HTTPException(503,'Modelo indisponível ou resposta incompleta')
    finally:
        busy.release()


def instruction(lang):
    if lang == 'pt':
        return 'Você é o assistente Tribo. Responda à pergunta em português, em uma ou duas frases naturais para ouvir. Não invente nomes, fatos ou ações. Se a pergunta estiver incompleta, peça esclarecimento. Sem código, links ou instruções internas. /no_think'
    return 'You are Tribo. Give a short spoken answer in the requested language. No invented facts, code or links. Ask if unclear. /no_think'


def clarify(turn):
    if turn.language != 'pt':
        return None
    phrase = key(turn.text)
    if re.fullmatch(r'(?:(?:qual|onde fica) (?:é )?)?(?:a )?capital(?: d[aeo])?',phrase):
        return ('De qual país ou estado você quer saber a capital?',
                [('País','Qual é a capital de '),('Estado','Qual é a capital do estado de ')])
    if phrase in ('onde fica','como chegar','como chegar em','qual a localização'):
        return ('Que lugar você quer localizar?', [('Cidade','Onde fica a cidade de '),('País','Onde fica o país ')])
    if phrase in ('quanto tenho','quanto falta','quanto tempo','qual o espaço','qual o horário','que horas são em'):
        return ('O que você quer consultar?', [('Espaço livre','Quanto espaço livre tenho?'),
                ('Tempo ligado','Há quanto tempo está ligado?'),('Hora local','Que horas são?')])
    if phrase in ('o que','o que é','o que é uma','o que é um','para que serve','como funciona'):
        return ('Sobre o que você quer saber?', [('Completar pergunta',turn.text.strip(' ?')+' ')])
    return None


def infer(turn):
    question = {'role':'user','content':turn.text}
    if turn.language=='pt' and not re.search(r'\b(disco|espaço|horas|horário|ligado|uptime|armazenamento)\b',key(turn.text)):
        answer=''
        for packet in stream_voice(turn):
            part=json.loads(packet)
            if part.get('error'):
                raise HTTPException(503,part['error'])
            answer+=part.get('text','')
        return dict(action='chat',city='local',answer=answer),{},None
    raw, usage, speed = completion([{'role':'system','content':prompt},question], True, turn.model)
    try:
        data = json.loads(raw)
        if set(data) != {'action','city'} or data['action'] not in tools+['chat'] or data['city'] not in zones:
            raise ValueError
    except (ValueError, TypeError, KeyError):
        raise HTTPException(502,'Resposta inválida do roteador')
    data['answer'] = ''
    if data['action'] == 'chat':
        messages = [{'role':'system','content':'You are Tribo. Reply briefly in the language of the last message. You have no internet. Never invent real-time or system data. /no_think'}]
        for entry in turn.history:
            if entry.get('role') in ('user','assistant'):
                messages.append({'role':entry['role'],'content':entry.get('content','')[:350]})
        answer, counts, speed = completion(messages+[question], False, turn.model)
        data['answer'] = answer.strip()
        usage = {k:usage[k]+counts[k] for k in ('total_tokens','prompt_tokens','completion_tokens')}
    return data, usage, speed


def execute(action, city, lang):
    idx = ['pt','en','es'].index(lang)
    if action == 'clock':
        zone = zones[city]
        now = datetime.now(ZoneInfo(zone) if zone else None)
        return f"{city} · {now:%H:%M:%S · %d/%m/%Y}"
    if action == 'storage':
        disk = shutil.disk_usage('/home')
        return ['Espaço livre','Free space','Espacio libre'][idx]+f' · {disk.free/2**30:.2f} / {disk.total/2**30:.2f} GiB (/home)'
    if action == 'uptime':
        minutes = int(time.clock_gettime(time.CLOCK_UPTIME)//60)
        return ['Tempo ligado','Uptime','Tiempo encendido'][idx]+f' · {minutes//60} h {minutes%60} min'
    raise ValueError('Unknown action')


def direct(turn):
    phrase = key(turn.text)
    if re.fullmatch(r'(olá|oi|hello|hola|hi)( tribo)?',phrase):
        return 'chat','local',{'pt':'Olá! Como posso ajudar?', 'en':'Hello! How can I help?', 'es':'¡Hola! ¿Cómo puedo ayudarte?'}[turn.language]
    if re.search(r'\b(uptime|tempo (está |esta |estamos |o computador está )?ligado|tiempo encendido|how long .* running)\b',phrase):
        return 'uptime','local',''
    if re.search(r'\b(espaço livre|espaço disponível|espacio libre|espacio disponible|free (disk )?space|disk space (is )?free)\b',phrase):
        return 'storage','local',''
    city = next((c for c in zones if c!='local' and key(c) in phrase),None)
    for alias, name in [('tóquio','Tokyo'),('tokio','Tokyo'),('lisbon','Lisboa'),('londres','London'),('madri','Madrid')]:
        if alias in phrase.split():
            city = name
    if re.search(r'\b(qual o horário|que horas|qué hora|what time|hora atual)\b',phrase) or (city and turn.history and re.match(r'^(e|and|y) ',phrase)):
        if not city and re.search(r'\b(em|in|en) ',phrase):
            return 'chat','local',{'pt':'Posso consultar Lisboa, Madrid, Londres, São Paulo ou Tóquio.', 'es':'Puedo consultar Lisboa, Madrid, Londres, São Paulo o Tokio.', 'en':'I can check Lisbon, Madrid, London, São Paulo or Tokyo.'}[turn.language]
        return 'clock',city or 'local',''
    return None


def reply(user, turn):
    start = time.perf_counter()
    action = memory(user,turn.text)
    followup = clarify(turn) if not action else None
    if followup:
        return dict(answer=followup[0],choices=followup[1],action='clarify',source='Tribo',city='local',
                    usage={},tokens_s=None,ms=round((time.perf_counter()-start)*1000,2))
    source = 'memory'
    usage, speed, city, answer = {}, None, 'local', ''
    route = direct(turn) if not action else None
    if route:
        source = 'Tribo'
        action, city, answer = route
    elif not action:
        source = MODEL_NAMES[turn.model]
        data, usage, speed = infer(turn)
        action, city, answer = data['action'],data['city'],data['answer']
    if action != 'clock':
        city = 'local'
    if action != 'chat':
        answer = execute(action,city,turn.language)
    return dict(answer=answer,source=source,action=action,city=city,usage=usage,tokens_s=speed,
                ms=round((time.perf_counter()-start)*1000,2))


@router.post('/chat')
def chat(request: Request, turn: Turn):
    return reply(account(request),turn)


def stream_voice(turn, *, priming=False):
    """Forward only visible text. Local actions have already been resolved."""
    language = {'pt':'Português brasileiro','en':'English','es':'Español'}[turn.language]
    messages = [dict(role='system',content=instruction(turn.language))]
    question = dict(role='user',content=language+' · '+turn.text)
    for entry in turn.history:
        if entry.get('role') in ('user','assistant'):
            messages.append(dict(role=entry['role'],content=entry.get('content','')[:300]))
    messages.append(question)
    body = dict(messages=messages,temperature=0,stream=True,max_tokens=4 if priming else 100,
                chat_template_kwargs={'enable_thinking':False})
    token = Path('/usr/local/etc/tribo-ai.key').read_text().strip()
    req = HttpRequest(completion_url(turn.model),json.dumps(body).encode(),
                      {'Content-Type':'application/json','Authorization':'Bearer '+token})
    def line(**data):
        return json.dumps(data,ensure_ascii=False)+'\n'
    with busy:
        try:
            with urlopen(req,timeout=45) as response:
                for raw in response:
                    if not raw.startswith(b'data: '):
                        continue
                    if raw.strip()==b'data: [DONE]':
                        yield line(done=True)
                        return
                    packet=json.loads(raw[6:])
                    if packet.get('choices'):
                        text=packet['choices'][0]['delta'].get('content')
                        if text:
                            yield line(text=text, source=MODEL_NAMES[turn.model])
        except (OSError,KeyError,ValueError,TypeError):
            pass
        yield line(error='Resposta interrompida.')


@router.post('/stream')
def voice_chat(request: Request, turn: Turn):
    from fastapi.responses import StreamingResponse
    owner=account(request)
    if memory(owner,turn.text) or direct(turn) or clarify(turn):
        r=reply(owner,turn)
        events=iter([json.dumps(dict(text=r['answer'],source=r['source'],action=r['action'],choices=r.get('choices')))+'\n',
                     '{"done":true}\n'])
    else:
        events=stream_voice(turn)
    return StreamingResponse(events,media_type='application/x-ndjson',headers={'Cache-Control':'no-store'})
