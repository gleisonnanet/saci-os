"""Web windows. The physical desktop owns geometry and window identities."""
import asyncio
import json
import math
import re
from pathlib import Path
from fastapi import HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse, Response
from starlette.staticfiles import StaticFiles
from tribo_cursor import generation, ACCOUNT
import desktop_auth
import webapps
import domain_modules

peers = {}
kiosk = {}
ALLOWED = {'workspace.files','storage.manager','system.diagnostics','audio.library','video.player','text.editor','development.code','reading.epub'}
READ = re.compile(r'(service-workspace\.files/(home|pastas|git-history|item|media|conteudo|analysis|volumes|remotos|seletor(?:/arquivo)?)|service-media\.music/musica/(perfil|faixas|detalhes|audio|capa|playlists|criacoes(?:/[0-9a-f-]{36})?)|service-storage\.manager/(inventory|analysis/[\w.-]+|cleanup)|service-system\.diagnostics/diagnostico)')

def available(ident):
    if not webapps.valid(ident):
        return False
    root=webapps.INSTALLED/ident
    try:
        app=webapps.registry.validate(json.loads((root/'.origem-git.json').read_text()))
        return (app['publicador']=='tribo-os' and webapps.registry.mount_name(app)==ident
                and not (webapps.INSTALLED/(ident+'.link')).exists()
                and any(key in ALLOWED and webapps.registry.POLICY['owners'].get(key)==app['id']
                        for key in app['servicos']))
    except (OSError,ValueError,KeyError,TypeError):
        return False

def attach(app, identity, cookie, sessions):
    from tribo_leitor import router as reader
    app.include_router(reader)

    @app.websocket('/api/tribo/windows')
    async def windows(ws:WebSocket):
        local=ws.url.scheme=='ws'
        token=ws.cookies.get(cookie,'')
        if local:
            if not ws.client or ws.client.host!='127.0.0.1' or ws.headers.get('origin')!='http://127.0.0.1:8000':
                return await ws.close(1008)
            name=ACCOUNT.read_text().strip()
        else:
            if ws.scope['server'][1]!=8445 or ws.headers.get('origin')!='https://'+ws.url.netloc:
                return await ws.close(1008)
            name=identity(token)
        stamp=generation(name)
        def valid():
            if not stamp or generation(name)!=stamp:return False
            if local:return desktop_auth.authorized(ws)
            return identity(token)==name and sessions.get(token,('',0,None))[2]==stamp
        if not valid():return await ws.close(1008)
        await ws.accept()
        group=peers.setdefault(stamp,set())
        try:
            if local:
                kiosk[stamp]=ws
                await ws.send_json({'op':'snapshot'})
            else:
                group.add(ws)
                if stamp in kiosk:await kiosk[stamp].send_json({'op':'snapshot'})
            while valid():
                try: msg=await asyncio.wait_for(ws.receive_json(),4)
                except asyncio.TimeoutError:continue
                if not valid() or not isinstance(msg,dict):break
                if msg.get('op')=='notice':
                    if stamp not in kiosk or (local and kiosk[stamp]!=ws):continue
                    payload=msg.get('notice')
                    if not isinstance(payload,dict) or len(json.dumps(payload))>8192:continue
                    if not isinstance(payload.get('id'),str) or not re.fullmatch('[a-f0-9-]{36}',payload['id']):continue
                    if payload.get('action') not in ('show','dismiss'):continue
                    if any(type(value) not in (str,int,bool) for value in payload.values()):continue
                    for other in [kiosk[stamp],*list(group)]:
                        if other is ws:continue
                        try:await other.send_json({'op':'notice','notice':payload})
                        except (RuntimeError,OSError):group.discard(other)
                    continue
                if local:
                    if kiosk.get(stamp)!=ws:break
                    if msg.get('op')!='state':continue
                    for peer in list(group):
                        try:await peer.send_json(msg)
                        except (RuntimeError,OSError):group.discard(peer)
                elif stamp in kiosk:
                    op=msg.get('op')
                    if op=='space':
                        action=msg.get('action')
                        target=msg.get('target',0)
                        key=msg.get('key','')
                        if action not in ('show','hide','select','move','add','remove','activate'):continue
                        if type(target) is not int or not 0<=target<8:continue
                        if action in ('move','activate') and (not isinstance(key,str) or not re.fullmatch('w[0-9]{1,10}',key)):continue
                        await kiosk[stamp].send_json(dict(op='space',action=action,target=target,
                            key=key if action in ('move','activate') else ''))
                        continue
                    if op=='split':
                        x,y=msg.get('horizontal'),msg.get('vertical')
                        if all(type(v) is int and 20<=v<=80 for v in (x,y)):
                            await kiosk[stamp].send_json(dict(op='split',horizontal=x,vertical=y,commit=msg.get('commit') is True))
                        continue
                    if op=='mode':
                        if msg.get('mode') in ('desktop','futurista'):
                            await kiosk[stamp].send_json(dict(op='mode',mode=msg['mode']))
                        continue
                    if op=='theme':
                        if msg.get('theme') in ('dark','light','high-contrast'):
                            await kiosk[stamp].send_json(dict(op='theme',theme=msg['theme']))
                        continue
                    if op not in ('focus','close','min','max','bounds','snapshot','view','arrow'):continue
                    key=msg.get('key','')
                    if not isinstance(key,str) or (op!='snapshot' and not re.fullmatch('w[0-9]{1,10}',key)):continue
                    action=dict(op=op,key=key)
                    if op=='arrow':
                        if msg.get('direction') not in ('left','right','up','down'):continue
                        action.update(direction=msg['direction'],shift=msg.get('shift') is True)
                    if op=='view':
                        view=msg.get('view')
                        if not isinstance(view,dict) or len(view)>12:continue
                        if any(not re.fullmatch('[a-zA-Z][a-zA-Z0-9_]{0,31}',k) or
                               (v is not None and type(v) not in (str,int,bool)) for k,v in view.items()):continue
                        if len(json.dumps(view,ensure_ascii=False).encode())>4096:continue
                        action['view']=view
                    if op=='bounds':
                        bounds=msg.get('bounds')
                        if not isinstance(bounds,list) or len(bounds)!=4 or not all(type(n) in (int,float) and math.isfinite(n) and 0<=n<=1 for n in bounds):continue
                        action['bounds']=bounds
                        if msg.get('tile') in ('left','right','top','bottom','top-left','top-right','bottom-left','bottom-right'):
                            action['tile']=msg['tile']
                    await kiosk[stamp].send_json(action)
        except (WebSocketDisconnect,ValueError,RuntimeError,OSError):pass
        finally:
            group.discard(ws)
            if kiosk.get(stamp)==ws:
                kiosk.pop(stamp,None)
                for peer in list(group):
                    try:await peer.send_json({'op':'state','rows':[],'focus':None})
                    except (RuntimeError,OSError):group.discard(peer)
            if not group and stamp not in kiosk:peers.pop(stamp,None)
            try:await ws.close()
            except RuntimeError:pass

    @app.middleware('http')
    async def app_origin(request:Request,call_next):
        reading = request.url.path.startswith('/api/leitor/')
        if reading or request.url.path.startswith('/api/caderno/'):
            from tribo_caderno import proxy
            if request.scope['server'][1]==8000:
                if request.url.netloc!='127.0.0.1:8000' or not request.client or request.client.host!='127.0.0.1':
                    return Response(status_code=403)
                name=ACCOUNT.read_text().strip()
                stamp=generation(name)
                def valid():
                    return desktop_auth.authorized(request) and generation(name)==stamp
            elif request.scope['server'][1]==8446 and re.fullmatch(r'[a-zA-Z0-9.-]+:8446',request.url.netloc):
                token=request.cookies.get(cookie,'')
                name=identity(token)
                stamp=generation(name)
                def valid():
                    return identity(token)==name and sessions.get(token,('',0,None))[2]==stamp and generation(name)==stamp
            else:
                return Response(status_code=403)
            if not name or not stamp or not valid():return Response(status_code=401)
            if reading:
                owner = webapps.registry.POLICY['owners'].get('reading.epub')
                if not owner or not available(owner):return Response(status_code=403)
                origin = request.headers.get('origin')
                app_origin = ('http://127.0.0.1:8001' if request.scope['server'][1] == 8000
                              else 'https://'+request.url.netloc)
                if origin not in (None, app_origin):return Response(status_code=403)
                if request.method not in ('GET','HEAD') and origin != app_origin:
                    return Response(status_code=403)
                if request.method == 'POST':
                    if request.headers.get('content-type','').split(';')[0] != 'application/json':
                        return Response(status_code=415)
                    try:
                        if not 0 <= int(request.headers.get('content-length','-1')) <= 16384:
                            return Response(status_code=413)
                    except ValueError:return Response(status_code=400)
                request.state.tribo_reader_account = name
                response = await call_next(request)
                response.headers['Cache-Control'] = 'private, no-store'
                if origin == 'http://127.0.0.1:8001':
                    response.headers['Access-Control-Allow-Origin'] = origin
                    response.headers['Access-Control-Allow-Credentials'] = 'true'
                return response
            if not available(webapps.registry.POLICY['owners']['text.editor']):return Response(status_code=403)
            return await proxy(request,name,stamp,valid)
        if request.scope['server'][1]!=8446:return await call_next(request)
        if not re.fullmatch(r'[a-zA-Z0-9.-]+:8446',request.url.netloc):return Response(status_code=400)
        token=request.cookies.get(cookie,'')
        name=identity(token)
        stamp=generation(name)
        if not name or not stamp or sessions.get(token,('',0,None))[2]!=stamp:
            return JSONResponse({'detail':'login_required'},401)
        path=request.url.path
        origin=request.headers.get('origin')
        if origin and origin!='https://'+request.url.netloc:return Response(status_code=403)
        if path=='/api/loja/apps/compatibilidade' and request.method=='GET':
            request.state.tribo_compatibility=True
            response=await call_next(request)
            response.headers['Cache-Control']='private, no-store'
            return response
        writing=request.method not in ('GET','HEAD')
        if writing:
            allowed={
                'POST':r'(criacoes(?:/[0-9a-f-]{36}/processar)?|playlists|importar)',
                'PUT':r'playlists/[0-9]+',
                'DELETE':r'playlists/[0-9]+',
            }.get(request.method)
            prefix='/api/apps/service-media.music/musica/'
            if (origin!='https://'+request.url.netloc
                or request.headers.get('content-type','').split(';')[0]!='application/json'):
                return Response(status_code=403)
            workspace_actions={'/api/apps/service-workspace.files/pacotes/leitura':'pacotes/leitura',
                               '/api/apps/service-workspace.files/relatorios/abertura':'relatorios/abertura'}
            if request.method=='POST' and path in workspace_actions:
                request.state.tribo_workspace_action=workspace_actions[path]
            elif allowed and path.startswith(prefix) and re.fullmatch(allowed,path[len(prefix):]):
                request.state.tribo_music_write=True
            else:
                return Response(status_code=403)
        try:
            if path.startswith('/api/'):
                request.state.tribo_app_read=True
                if path=='/api/volumes' or path=='/api/partition-admin/capabilities':
                    from partition_admin import capabilities
                    import volumes
                    if path.endswith('/capabilities'):return capabilities(request)
                    return await asyncio.to_thread(volumes.list_volumes,request)
                route=path.removeprefix('/api/apps/')
                if route=='discos/inventory':route='service-storage.manager/inventory'
                if not writing and not READ.fullmatch(route):return Response(status_code=403)
                ident,tail=route.split('/',1)
                if not available(domain_modules.provider(ident[8:])):return Response(status_code=403)
                response=await domain_modules.dispatch(ident,tail,request)
            else:
                parts=path.lstrip('/').split('/')
                if any(part.startswith('.') or not part for part in parts):return Response(status_code=404)
                if parts[:3]==['app','paje','icons'] and path.endswith(('.svg','.png','.webp')):
                    response=await StaticFiles(directory=str(webapps.UI/'app/paje/icons')).get_response('/'.join(parts[3:]),request.scope)
                elif parts[0]=='app' and len(parts)>2 and available(parts[1]):
                    if 'servidor' in parts or path.endswith(('.py','.pyc')):return Response(status_code=403)
                    files=webapps.WebFiles(directory=str(webapps.INSTALLED/parts[1]))
                    response=await files.get_response('/'.join(parts[2:]),request.scope)
                elif parts[:2]==['vendor','vs']:
                    response=await StaticFiles(directory=str(webapps.MONACO)).get_response('/'.join(parts[2:]),request.scope)
                elif parts[0] in ('paje-ui','paje-branding','shell'):
                    root=webapps.UI/('app/paje/css' if parts[0]=='shell' else parts[0])
                    response=await StaticFiles(directory=str(root)).get_response('/'.join(parts[1:]),request.scope)
                else:return Response(status_code=404)
                # Compatibility for signed packages released before remote rendering.
                if path.endswith('.js') and hasattr(response,'path'):
                    source=Path(response.path).read_text()
                    source=source.replace('http://127.0.0.1:8000','https://'+request.url.netloc)
                    if parts[-1] in ('WorkspaceFS.js','audio-api.js','app.js'):
                        source=re.sub(r"(:\s*)'8000'",r"\1'8446'",source)
                    response=Response(source,media_type='text/javascript')
            response.headers['Cache-Control']='private, no-store'
            response.headers['Content-Security-Policy']="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; frame-ancestors https://"+request.url.hostname+":8445"
            if path in ('/app/saci/index.html','/app/'+webapps.registry.POLICY['owners']['development.code']+'/index.html','/app/'+webapps.registry.POLICY['owners']['text.editor']+'/index.html'):
                response.headers['Content-Security-Policy']+="; worker-src 'self' blob:"
            return response
        except HTTPException as exc:return JSONResponse({'detail':exc.detail},exc.status_code)
