"""LAN entry point. Keep kiosk APIs and all graphics transports local."""
from pathlib import Path
import re
import socket
import secrets
import time
from fastapi import Depends, HTTPException, Request, WebSocket
from tribo_cursor import stream, generation, cleanup
from fastapi.responses import RedirectResponse, JSONResponse, HTMLResponse


class NetworkBoundary:
    def __init__(self, app, port=8445):
        self.app, self.port = app, port

    async def __call__(self, scope, receive, send):
        if scope.get('scheme') in ('https','wss'):
            path = scope['path']
            if scope['type'] == 'websocket':
                if path in ('/api/tribo/windows','/api/voice/listen') and scope['server'][1]==8445:
                    return await self.app(scope,receive,send)
                if path != '/api/tribo/cursor' or scope['server'][1]!=8445:
                    await send({'type':'websocket.close','code':1008})
                    return
                scope = dict(scope, path='/api/web/cursor')
            elif scope['server'][1] == 8443:
                if path not in ('/', '/rede', '/diagnostico'):
                    await JSONResponse({'detail':'not_found'},status_code=404)(scope,receive,send)
                    return
                if path == '/':
                    scope = dict(scope, path='/diagnostico')
            elif path == '/api/session/lock':
                scope = dict(scope, path='/api/web/lock')
            return await self.app(scope,receive,send)
        if scope['type'] not in ('http','websocket') or scope.get('client', ('',))[0] == '127.0.0.1':
            return await self.app(scope,receive,send)
        if scope['type']=='websocket':
            await send({'type':'websocket.close','code':1008})
            return
        request = Request(scope)
        host = request.url.hostname or ''
        if (request.method in ('GET','HEAD') and not request.url.path.startswith('//')
                and re.fullmatch(r'[a-zA-Z0-9.-]+',host)
                and host in {scope['server'][0],socket.gethostname().split('.')[0]+'.local'}):
            response = RedirectResponse(str(request.url.replace(scheme='https',netloc=f'{host}:{self.port}')),status_code=307)
        else:
            response = JSONResponse({'detail':'local_only'},status_code=403)
        await response(scope,receive,send)


def attach(app, administrator, ui):
    @app.on_event('startup')
    async def init_cursor():
        cleanup('remote')
    sessions = {}

    cookie = '__Host-tribo-web'

    def identity(token):
        name, expires, stamp = sessions.get(token, ('',0,None))
        if time.monotonic() >= expires or (stamp and generation(name) != stamp):
            sessions.pop(token,None)
            return ''
        return name

    app.state.voice_auth = lambda ws: bool(identity(ws.cookies.get(cookie,''))) and ws.headers.get('origin')=='https://'+ws.url.netloc

    @app.websocket('/api/web/cursor')
    async def cursor(ws: WebSocket):
        token = ws.cookies.get(cookie,'')
        name = identity(token)
        if not name or ws.url.scheme!='wss' or ws.headers.get('origin')!='https://'+ws.url.netloc:
            await ws.close(code=1008)
            return
        await stream(ws,name,'remote',lambda: identity(token)==name)

    @app.get('/')
    async def start(request: Request):
        if identity(request.cookies.get(cookie,'')):
            return RedirectResponse('/desktop/',status_code=303)
        return HTMLResponse((ui/'app/paje/login/network.html').read_text())

    @app.post('/api/web/login')
    def login(request: Request, name=Depends(administrator)):
        if request.headers.get('origin') != 'https://'+request.url.netloc:
            raise HTTPException(403)
        now = time.monotonic()
        for token in list(sessions):
            if sessions.get(token,('',0,None))[1] <= now:
                sessions.pop(token,None)
        if len(sessions)>=64:
            raise HTTPException(429)
        token = secrets.token_urlsafe(32)
        sessions[token] = (name, now+1800, generation(name))
        response = JSONResponse({'ok':True})
        response.set_cookie(cookie,token,secure=True,httponly=True,samesite='strict',max_age=1800)
        return response

    @app.middleware('http')
    async def protect(request: Request, call_next):
        if request.url.scheme != 'https':
            return await call_next(request)
        path = request.url.path
        control = path.startswith("/api/settings/panel/") or path in {'/api/settings/controls/'+key for key in
                           ('network','keyboard','mouse','datetime','logs','fonts','fonts/google','appearance','notifications','windows','desktop')}
        if path.startswith('/api/') and not (control or
            path in {'/api/workspace/code/edit','/api/workspace/code/operacoes','/api/workspace/text','/api/health','/api/web/login','/api/web/lock','/api/saci/machine',
                     '/api/settings/accounts','/api/settings/energy','/api/settings/policy',
                     '/api/audio','/api/loja','/api/paje/tela','/api/system','/api/system/processes'} or
            path.startswith(('/api/voice/', '/api/ai/', '/api/loja/', '/api/paje/tela/'))):
            return JSONResponse({'detail':'local_only'},status_code=403)
        if request.method not in ('GET','HEAD') and (
            request.headers.get('origin') != 'https://'+request.url.netloc or
            (path.startswith('/api/settings/') and not control)):
            return JSONResponse({'detail':'forbidden'},status_code=403)
        if request.url.path not in ('/', '/api/web/login','/diagnostico','/favicon.ico','/rede','/tribo-mark.svg') and not request.url.path.startswith('/paje-ui/css/'):
            token = request.cookies.get(cookie,'')
            request.state.tribo_admin = identity(token)
            request.state.tribo_generation = sessions.get(token,('',0,None))[2]
            if not request.state.tribo_admin:
                if request.headers.get('sec-fetch-dest') == 'document' or request.url.path.startswith('/desktop'):
                    return RedirectResponse('/?next=docs' if request.url.path.rstrip('/') == '/docs' else '/',status_code=303)
                return JSONResponse({'detail':'login_required'},status_code=401)
        if not re.fullmatch(r'[a-zA-Z0-9.:-]+',request.url.netloc):
            return JSONResponse({'detail':'invalid_host'},status_code=400)
        response = await call_next(request)
        response.headers['Cache-Control']='no-store'
        response.headers['Content-Security-Policy']="frame-ancestors 'self'; connect-src 'self' blob: wss://"+request.url.netloc+"; frame-src 'self' blob: https://"+request.url.hostname+":8446; object-src 'none'"
        return response

    @app.post('/api/workspace/code/{operation}', tags=['Code'], summary='Salvar ou criar arquivo de texto do Workspace')
    async def code_document(operation: str, request: Request):
        import domain_modules, tribo_registry
        name = getattr(request.state, 'tribo_admin', '')
        stamp = getattr(request.state, 'tribo_generation', None)
        if (request.url.scheme != 'https' or request.scope['server'][1] != 8445 or not name
                or not stamp or generation(name) != stamp or operation not in ('edit','operacoes')
                or request.headers.get('content-type','').split(';')[0] != 'application/json'
                or not tribo_windows.available(tribo_registry.POLICY['owners']['development.code'])):
            raise HTTPException(403)
        try:
            data = await request.json()
            path = data['path']
            if not isinstance(path,str) or path.split('/')[0]!='Projects':
                raise ValueError()
            if operation == 'operacoes':
                filename = data['name']
                if (data['action'] not in ('create','mkdir') or (path=='Projects' and data['action']!='mkdir')
                        or not isinstance(filename,str) or not filename
                        or '/' in filename or not isinstance(data.get('content',''),str) or len(data.get('content',''))>2048):
                    raise ValueError()
                path = path + '/' + filename if path else filename
            if (not isinstance(path,str) or not path or '\\' in path or
                    any(not part or part.startswith(('.', '@')) for part in path.split('/'))):
                raise ValueError()
        except (ValueError, KeyError, TypeError):
            raise HTTPException(422,'Arquivo inválido.')
        request.state.tribo_code_write = operation
        return await domain_modules.dispatch('service-workspace.files',operation,request)

    @app.post('/api/workspace/text')
    async def save_document(request: Request):
        import domain_modules,tribo_registry
        name=getattr(request.state,'tribo_admin','')
        stamp=getattr(request.state,'tribo_generation',None)
        if (request.url.scheme!='https' or request.scope['server'][1]!=8445 or not name or
            not stamp or generation(name)!=stamp or request.headers.get('origin')!='https://'+request.url.netloc or
            request.headers.get('content-type','').split(';')[0]!='application/json' or
            not tribo_windows.available(tribo_registry.POLICY['owners']['text.editor'])):
            raise HTTPException(403)
        try:
            payload=await request.json()
            path=payload['path']
            if not isinstance(path,str) or not path.lower().endswith(('.txt','.md','.markdown','.csv')):
                raise ValueError()
            if any(not part or part.startswith(('.','@')) for part in path.split('/')):
                raise ValueError()
        except (KeyError,ValueError,TypeError):
            raise HTTPException(422,'invalid_document')
        request.state.tribo_text_write=True
        return await domain_modules.dispatch('service-workspace.files','edit',request)

    @app.post('/api/web/lock')
    async def logout(request: Request):
        if request.headers.get('origin') != 'https://'+request.url.netloc:
            raise HTTPException(403)
        sessions.pop(request.cookies.get(cookie,''),None)
        response = JSONResponse({'locked':True})
        response.delete_cookie(cookie,secure=True,httponly=True,samesite='strict')
        return response

    @app.get('/api/health')
    def health(request: Request):
        return {'status':'ok', 'product':'Tribo', 'mode':'web', 'cursor':bool(generation(getattr(request.state,'tribo_admin','')))}

    import tribo_windows
    tribo_windows.attach(app,identity,cookie,sessions)

    @app.get('/favicon.ico', include_in_schema=False)
    def favicon():
        return RedirectResponse('/tribo-mark.svg')

