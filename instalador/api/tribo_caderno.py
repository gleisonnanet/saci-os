"""Private, session-gated SilverBullet space. Never relay a browser cookie."""
import asyncio, json, os, pwd, re, sqlite3
from contextlib import closing
from pathlib import Path
from urllib.parse import quote
import httpx
from fastapi.responses import Response, StreamingResponse
from starlette.background import BackgroundTask

BASE='/api/caderno/'
UP='http://127.0.0.1:3097'
CONFIG=Path('/var/db/tribo-caderno.json')
lock=asyncio.Lock()
client=None
ticket=None

def preferences(user, data=None):
    uid = pwd.getpwnam(user).pw_uid
    directory = Path('/var/db/tribo-texto')
    directory.mkdir(mode=0o700, exist_ok=True)
    path = directory / f'{uid}.sqlite3'
    fd = os.open(path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    os.close(fd)
    with closing(sqlite3.connect(path, timeout=5)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS preferences (id INTEGER PRIMARY KEY CHECK (id=1), '
                   'font INTEGER NOT NULL, files INTEGER NOT NULL)')
        if data is not None:
            db.execute('INSERT OR REPLACE INTO preferences VALUES (1, ?, ?)', (data['font'], data['files']))
        row = db.execute('SELECT font, files FROM preferences WHERE id=1').fetchone()
        return {'font': row[0], 'files': bool(row[1])} if row else {'font': 16, 'files': True}


async def proxy(request,user,stamp,valid):
    global client,ticket
    origin=request.url.scheme+'://'+request.url.netloc
    if not stamp or not user or not valid():return Response(status_code=401)
    if not CONFIG.exists():return Response(status_code=503)
    cfg=json.loads(CONFIG.read_text())
    if cfg['account']!=user:return Response(status_code=403)
    path=request.url.path[len(BASE):]
    if any(x in ('.','..') for x in path.split('/')) or '\\' in path or path.startswith('/'):
        return Response(status_code=400)
    standard=re.fullmatch(r'\.fs/Library/Std/Plugs/(editor|emoji|image-viewer|index|object-graph|sync)\.plug\.js',path)
    if path.startswith('.fs/Library/Std/Plugs/') and request.method not in ('GET','HEAD'):
        return Response(status_code=403)
    if not standard and path.startswith('.fs/') and request.headers.get('sec-fetch-dest') in ('document','iframe','script','worker','object'):
        return Response(status_code=403)
    if path.split('/')[0] in ('.auth','.dashboard','.instance','.shell','service_worker.js','.logout'):
        return Response(status_code=403)
    if request.method not in ('GET','HEAD','PUT','POST','DELETE','PATCH'):return Response(status_code=405)
    if request.headers.get('origin',origin)!=origin or (request.method not in ('GET','HEAD') and request.headers.get('origin')!=origin):
        return Response(status_code=403)
    if request.headers.get('sec-fetch-site','same-origin') not in ('same-origin','none'):
        return Response(status_code=403)
    if request.headers.get('sec-fetch-dest')=='serviceworker':return Response(status_code=403)
    if path=='.tribo/preferencias':
        data=None
        if request.method=='POST':
            if request.headers.get('content-type','').split(';')[0]!='application/json':
                return Response(status_code=415)
            try:
                raw=bytearray()
                async for block in request.stream():
                    raw.extend(block)
                    if len(raw)>1024:return Response(status_code=413)
                data=json.loads(raw)
                if (not isinstance(data,dict) or type(data.get('font')) is not int
                        or not 12<=data['font']<=32 or type(data.get('files')) is not bool):
                    return Response(status_code=422)
            except ValueError:return Response(status_code=400)
        elif request.method!='GET':
            return Response(status_code=405)
        result=await asyncio.to_thread(preferences,user,data)
        if not valid():return Response(status_code=401)
        return Response(json.dumps(result),media_type='application/json',headers={'Cache-Control':'private, no-store'})
    if path=='.tribo/etiquetas/notas':
        import domain_modules
        if request.method!='GET':return Response(status_code=405)
        params=request.query_params.multi_items()
        tag=request.query_params.get('all_of','')
        if len(params)!=1 or not tag.strip() or len(tag)>64 or ',' in tag or not tag.isprintable():
            return Response(status_code=400)
        request.state.tribo_app_read=True
        reply=await domain_modules.dispatch('service-workspace.files','etiquetas/buscar',request)
        if not valid():return Response(status_code=401)
        if reply.status_code!=200:return Response(status_code=reply.status_code)
        # Only return Markdown paths in this account's vault, never Workspace metadata.
        paths=[]
        for row in json.loads(reply.body):
            name=row.get('path','')
            if (row.get('type')=='file' and name.startswith(cfg['folder']+'/')
                    and name.endswith('.md') and '\\' not in name
                    and all(part and not part.startswith(('.', '@')) for part in name.split('/'))):
                paths.append(name)
        return Response(json.dumps(paths),media_type='application/json',headers={'Cache-Control':'no-store'})
    if path=='.tribo/etiquetas':
        import domain_modules
        note=request.query_params.get('path','')
        if note and (not note.startswith(cfg['folder']+'/') or not note.endswith('.md')
                     or any(not x or x.startswith('.') for x in note.split('/')) or '\\' in note):
            return Response(status_code=400)
        if request.method=='GET':
            request.state.tribo_app_read=True
            route='item' if note else 'etiquetas'
        elif request.method=='POST' and note and request.headers.get('content-type')=='application/json':
            try:
                data=await request.json()
                if not isinstance(data,dict) or data.get('paths')!=[note] or data.get('mode') not in ('add','remove'):
                    return Response(status_code=400)
            except ValueError:return Response(status_code=400)
            request.state.tribo_note_labels=True
            route='etiquetas/aplicar'
        else:return Response(status_code=405)
        result=await domain_modules.dispatch('service-workspace.files',route,request)
        result.headers['Cache-Control']='no-store'
        return result
    if path=='.tribo':return Response(json.dumps({'folder':cfg['folder']}),media_type='application/json',headers={'Cache-Control':'no-store'})
    headers={k:v for k,v in request.headers.items() if k in ('accept','content-type','if-none-match','if-modified-since','if-match','range','x-sync-mode','x-last-modified','x-content-length','x-requested-with','x-permission','x-index','x-silverbullet-client')}
    headers['origin']=UP
    body=bytearray()
    async for block in request.stream():
        body.extend(block)
        if len(body)>12*1024*1024:return Response(status_code=413)
    try:
        async with lock:
            if client is None:client=httpx.AsyncClient(base_url=UP,trust_env=False,timeout=65)
            if ticket!=stamp:
                client.cookies.clear()
                auth=await client.post(BASE+'.auth',headers={'origin':UP},data={'username':cfg['user'],'password':cfg['password'],'sharedComputer':'true'})
                if auth.status_code!=200 or auth.json().get('status')!='ok':return Response(status_code=503)
                ticket=stamp
        if not valid():return Response(status_code=401)
        url=BASE+quote(path,safe='/@:-')+('?' + request.url.query if request.url.query else '')
        r=await client.send(client.build_request(request.method,url,content=bytes(body),headers=headers),stream=True)
        if r.status_code in (401,403) or r.is_redirect:
            ticket=None
        out={k:v for k,v in r.headers.items() if k in ('content-type','etag','last-modified','content-range','accept-ranges','content-disposition','x-permission','x-last-modified','x-content-length') or k.startswith('x-silverbullet-')}
        out.update({'cache-control':'private, no-store','x-content-type-options':'nosniff','content-security-policy':"object-src 'none'; frame-ancestors 'self'"+(' https://'+request.url.hostname+':8445' if request.url.scheme=='https' else '')})
        async def stream():
            try:
                async for chunk in r.aiter_bytes():
                    if not valid():break
                    yield chunk
            finally:await r.aclose()
        return StreamingResponse(stream(),status_code=r.status_code,headers=out,background=BackgroundTask(r.aclose))
    except (ValueError,httpx.HTTPError):
        ticket=None
        return Response(status_code=502)
