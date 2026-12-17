"""Streaming CPU router benchmark. No tools are executed."""
import json, time, subprocess
from tribo_ai import Path, HttpRequest, urlopen, schema, zones, tools
cases = [('How much disk space is free?', 'storage','local'),
         ('¿Qué hora es en Madrid?', 'clock','Madrid'),
         ('Há quanto tempo está ligado?', 'uptime','local'),
         ('Qual o horário em Tóquio?', 'clock','Tokyo'),
         ('Espacio disponible en el disco', 'storage','local'),
         ('Tell me a joke','chat','local')]
shape = dict(schema, properties={k:v for k,v in schema['properties'].items() if k!='answer'},required=['action','city'])
token = Path('/usr/local/etc/tribo-ai.key').read_text().strip()
prompt = 'Route only. clock=current time, storage=available disk space, uptime=time since computer started, chat=anything else. city=local unless asking clock in a named city. /no_think'
for text, expected, city in cases:
    body = dict(stream=True,stream_options={'include_usage':True},temperature=0,max_tokens=60,
                messages=[dict(role='system',content=prompt),dict(role='user',content=text)],
                chat_template_kwargs={'enable_thinking':False},response_format={'type':'json_object','schema':shape})
    req=HttpRequest('http://127.0.0.1:18091/v1/chat/completions',json.dumps(body).encode(),
                    {'Authorization':'Bearer '+token,'Content-Type':'application/json'})
    start=time.perf_counter()
    first=None
    content=''
    timings={}
    with urlopen(req,timeout=60) as response:
        for line in response:
            if not line.startswith(b'data: ') or b'[DONE]' in line: continue
            data=json.loads(line[6:])
            timings=data.get('timings') or timings
            if not data.get('choices'):continue
            delta=data['choices'][0]['delta'].get('content')
            if delta:
                first=first or time.perf_counter()
                content+=delta
    elapsed=time.perf_counter()-start
    try:
        result=json.loads(content)
        valid=isinstance(result,dict) and set(result)=={'action','city'} and result['action'] in tools+['chat'] and result['city'] in zones
    except (ValueError,TypeError):
        result={}
        valid=False
    print(json.dumps(dict(valid=valid,correct=valid and result['action']==expected,exact=result==dict(action=expected,city=city),
                          ttft=round(first-start,3) if first else None,total=round(elapsed,3),result=result,
                          tps=timings.get('predicted_per_second'))),flush=True)
print(subprocess.check_output(['ps','-o','rss=','-p',Path('/var/run/tribo-worker.pid').read_text().strip()],text=True).strip())
