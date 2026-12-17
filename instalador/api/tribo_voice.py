"""Shared CPU voice adapters for the authenticated Tribo API."""
import asyncio
import base64
import os
import pwd
import subprocess
import tempfile
import uuid
import threading
import time
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field
from store import check_local
from tribo_speech import engines, warm_state
from tribo_vad import SpeechSegmenter, _pcm_to_wav, evaluate_segment, HAS_WEBRTCVAD

router = APIRouter(prefix='/api/voice', tags=['Voz'])
root = Path('/home/tribo/ai/voice')
lock = threading.Lock()
asr_lock = threading.Lock()
tuning = dict(max_segment_s=20, energy_threshold=.006, trigger_ratio=.5, release_ratio=.9,
              pre_ms=300, silence_end_ms=700, aggressiveness=2, min_speech_ms=300,
              min_voiced_ratio=.08, min_avg_energy=.003)


class Settings(BaseModel):
    speed: float = Field(default=1, ge=.65, le=1.6)


class Generate(BaseModel):
    text: str = Field(min_length=1,max_length=500)
    mode: Literal['design']='design'
    engine: Literal['piper','kokoro','libra']='piper'
    voice: Literal['faber','lessac','davefx','pf_dora','af_heart','ef_dora','sofia'] | None=None
    language: Literal['pt','pt-BR','pt-br','Auto','en','es','en-us','es-es']='pt-BR'
    settings: Settings = Field(default_factory=Settings)
    return_base64: bool = True


def run(tool, args, data=b''):
    user = pwd.getpwnam('triboai')
    try:
        proc = subprocess.run(['/usr/local/bin/'+tool,*args],input=data,capture_output=True,
                              user=user.pw_uid,group=user.pw_gid,extra_groups=[],cwd=root,
                              env={'PATH':'/usr/local/bin:/usr/bin:/bin','LANG':'en_US.UTF-8'},
                              timeout=65,check=True)
        return proc.stdout
    except subprocess.TimeoutExpired:
        raise HTTPException(504,'Tempo de processamento excedido')
    except (OSError,subprocess.CalledProcessError):
        raise HTTPException(422,'Falha no processamento de áudio')


def pcm(wav):
    if wav[:4]!=b'RIFF' or wav[8:12]!=b'WAVE':
        raise HTTPException(415,'Envie um arquivo WAV')
    audio=run('ffmpeg',['-v','error','-protocol_whitelist','pipe','-f','wav','-i','pipe:0',
                        '-t','30.1','-ac','1','-ar','16000','-f','s16le','pipe:1'],wav)
    if not 3200<=len(audio)<=960000:
        raise HTTPException(422,'Duração aceita de 0,1 a 30 segundos')
    return audio


def vox_available(language):
    directory = root/'vox'/language
    return (directory/'final.mdl').is_file() or (directory/'am/final.mdl').is_file()


def recognize(audio, language, engine='vox'):
    if language != 'auto' and engine=='vox':
        if not vox_available(language):
            raise HTTPException(503,'Modelo Vox indisponível para este idioma')
        return engines['vox'].request(base64.b64encode(audio).decode(),language).decode()
    if not whisper_available():
        raise HTTPException(503,'Whisper indisponível neste computador')
    user=pwd.getpwnam('triboai')
    with tempfile.NamedTemporaryFile(suffix='.wav',dir=root) as f:
        f.write(_pcm_to_wav(bytes(9600)+audio+bytes(16000)))
        f.flush()
        os.fchown(f.fileno(),-1,user.pw_gid)
        os.fchmod(f.fileno(),0o640)
        text=run('whisper-cli',['-m','base.bin','-ng','-np','-nt','-t','3','-l',language,'-bs','1','-bo','1','-nf','-f',f.name])
    return text.decode('utf-8',errors='replace').strip()


def whisper_available():
    return (root/'base.bin').is_file() and Path('/usr/local/bin/whisper-cli').is_file()


@router.get('/health')
def health(request: Request):
    check_local(request)
    return {'warmup':dict(warm_state),'vad':HAS_WEBRTCVAD,'asr':vox_available('pt'), 'engine':'vox',
            'languages':[lang for lang in ('pt','en','es') if vox_available(lang)],
            'auto':whisper_available(), 'recognizers':['vox']+(['whisper'] if whisper_available() else []),
            'tts':all((root/f).is_file() for f in ['faber.onnx','faber.onnx.json']) and Path('/usr/local/bin/piper').exists(),
            'voices':['faber','lessac','davefx','pf_dora','af_heart','ef_dora','sofia'],
            'resident':{name:w.ready() for name,w in engines.items()},'default_tts':'piper','sample_rate':16000}


@router.post('/generate')
def generate(request: Request, body: Generate):
    check_local(request)
    if not body.text.strip():
        raise HTTPException(422,'Texto vazio')
    if not lock.acquire(False):
        raise HTTPException(429,'Voz ocupada')
    try:
        start=time.monotonic()
        lang='pt' if body.language=='Auto' else body.language.split('-')[0]
        voice={'piper':{'pt':'faber','en':'lessac','es':'davefx'},
               'kokoro':{'pt':'pf_dora','en':'af_heart','es':'ef_dora'},
               'libra':dict.fromkeys(['pt','en','es'],'sofia')}[body.engine][lang]
        if body.voice and body.voice!=voice:
            raise HTTPException(422,'Voz incompatível com o motor ou idioma.')
        audio=engines[body.engine].request(' '.join(body.text.split()),lang,body.settings.speed)
        if audio[:4]!=b'RIFF':
            raise HTTPException(503,'Voz indisponível')
        if not body.return_base64:
            from fastapi.responses import Response
            return Response(audio,media_type='audio/wav')
        return dict(audio_base64=base64.b64encode(audio).decode(),voice=voice,engine=body.engine,format='wav',
                    ms=round((time.monotonic()-start)*1000))
    finally:
        lock.release()


@router.post('/transcribe')
def transcribe(request: Request,file: UploadFile=File(...),language:Literal['pt','en','es','auto']=Form('pt'),
               engine:Literal['vox','whisper']=Form('vox'),task:Literal['transcribe']=Form('transcribe')):
    check_local(request)
    if not asr_lock.acquire(False):
        raise HTTPException(429,'Voz ocupada')
    try:
        start=time.monotonic()
        wav=file.file.read(6000001)
        if len(wav)>6000000:
            raise HTTPException(413,'Máximo de 6 MB')
        audio=pcm(wav)
        segmenter=SpeechSegmenter(tuning)
        events=segmenter.feed(audio)
        last=segmenter.flush()
        if last:
            events.append(last)
        speech=any(e['type']=='end' and not evaluate_segment(e,tuning) for e in events)
        text=recognize(audio,language,engine) if speech else ''
        return dict(text=text,language=language,engine='whisper' if language=='auto' else engine,duration=len(audio)/32000,ms=round((time.monotonic()-start)*1000))
    finally:
        asr_lock.release()


async def listen(ws, valid):
    if not valid() or not HAS_WEBRTCVAD:
        return await ws.close(code=1008)
    language = ws.query_params.get('language')
    if language and language not in ('pt','en','es'):
        return await ws.close(code=1008)
    continuous = language and ws.query_params.get('continuous') == '1'
    await ws.accept()
    while valid():
        if not await listen_turn(ws, valid, language):
            return
        if not continuous:
            return await ws.close()
        # Discard packets already queued by the browser before speech_end.
        try:
            async with asyncio.timeout(180):
                while True:
                    packet = await ws.receive()
                    if packet['type']=='websocket.disconnect':
                        return
                    if not valid():
                        return await ws.close(code=1008)
                    if packet.get('text')=='resume':
                        break
        except TimeoutError:
            return await ws.close(code=1001)
    await ws.close(code=1008)


async def listen_turn(ws, valid, language):
    sid = uuid.uuid4().hex
    async def decode(chunk=b'', final=False, cancel=False):
        payload = dict(id=sid,pcm=base64.b64encode(chunk).decode(),final=final,cancel=cancel)
        result = await asyncio.to_thread(engines['vox'].request,payload,language)
        return result.decode()
    previous = ''
    candidate = None
    config = dict(tuning,silence_end_ms=300) if language else tuning
    if language == 'pt':
        # Keep pre-roll, trigger after 120 ms of voice, tolerate short pauses.
        config = dict(config,trigger_ratio=.4,silence_end_ms=360)
    whisper = ws.query_params.get('recognizer') == 'whisper'
    if whisper:
        config = dict(config, silence_end_ms=1300, release_ratio=.98, max_segment_s=30)
    segmenter=SpeechSegmenter(config)
    await ws.send_json(dict(event='ready',sample_rate=16000,engine='webrtcvad'))
    try:
        async with asyncio.timeout(32) as deadline:
            remaining=960000
            while remaining>0:
                msg=await ws.receive()
                if msg['type']=='websocket.disconnect':
                    return
                if not valid():
                    return await ws.close(code=1008)
                chunk=b''
                if msg.get('text')=='stop':
                    end=segmenter.flush()
                    events=[end] if end else []
                    remaining=0
                else:
                    chunk=msg.get('bytes') or b''
                    if not chunk or len(chunk)%2 or len(chunk)>min(remaining,16384):
                        return await ws.close(code=1009)
                    remaining-=len(chunk)
                    events=segmenter.feed(chunk)
                if language and chunk:
                    partial = await decode(chunk)
                    if partial and partial != previous:
                        previous = partial
                        await ws.send_json(dict(event='partial',text=partial))
                    if segmenter.last_voiced:
                        candidate = None
                    elif segmenter.triggered and partial and candidate!=partial:
                        candidate = partial
                        await ws.send_json(dict(event='candidate',text=partial))
                for ev in events:
                    if ev['type']=='start':
                        if whisper:
                            # Waiting for speech must not consume the recording budget.
                            remaining = 960000
                            deadline.reschedule(asyncio.get_running_loop().time()+40)
                        await ws.send_json(dict(event='speech_start'))
                    elif not evaluate_segment(ev,config):
                        if language:
                            text=await decode(final=True)
                            if not valid():
                                return await ws.close(code=1008)
                            result = dict(event='speech_end',text=text,engine='vox',duration=ev['duration'])
                            if whisper:
                                result['limit_reached'] = bool(ev.get('forced'))
                                result['audio_base64']=base64.b64encode(_pcm_to_wav(ev['pcm'])).decode()
                            await ws.send_json(result)
                        else:
                            await ws.send_json(dict(event='speech_end',duration=ev['duration'],
                                audio_base64=base64.b64encode(_pcm_to_wav(ev['pcm'])).decode()))
                        return True
                    elif language:
                        await decode(cancel=True)
                        previous = ''
    except WebSocketDisconnect:
        return
    except TimeoutError:
        pass
    finally:
        if language:
            await decode(cancel=True)
    if language and ws.query_params.get('continuous') == '1':
        await ws.send_json(dict(event='speech_end', text='', duration=0))
    return True


@router.websocket('/listen')
async def microphone(ws: WebSocket):
    from desktop_auth import authorized
    if ws.url.scheme=='wss':
        return await listen(ws,lambda: ws.app.state.voice_auth(ws))
    await listen(ws,lambda: ws.client.host=='127.0.0.1' and ws.headers.get('origin')=='http://127.0.0.1:8000'
                 and ws.headers.get('host')=='127.0.0.1:8000' and authorized(ws))
