"""Lazy ASGI domain modules. HTTP belongs to the main API; workers use private IPC."""
import asyncio
import base64
import hashlib
import grp
import json
import logging
import os
from pathlib import Path
import pwd
import socket
import stat
import sys
from datetime import datetime, timezone
from tempfile import NamedTemporaryFile
from dataclasses import dataclass

from fastapi import HTTPException, Request
from starlette.responses import Response
from starlette.concurrency import run_in_threadpool

TIMEOUT = 15
LIMIT = 8 * 1024 * 1024


import tribo_registry as registry

def provider(name):
    import webapps
    return registry.resolve(webapps.INSTALLED,name)

def account_module(ident):
    return ident == registry.POLICY['mounts'][registry.POLICY['owners'][registry.POLICY['account_service']]]

def registry_entry(ident):
    import webapps
    if not webapps.valid(ident):
        raise HTTPException(404)
    if (webapps.INSTALLED/(ident+'.link')).is_file():
        root = webapps.SHARE/'app'/ident
        if root.is_symlink() or not root.is_dir():
            raise HTTPException(503, 'Pasta vinculada indisponível.')
        return root
    root = webapps.INSTALLED/ident
    if not root.is_dir():
        raise HTTPException(404, 'Aplicativo sem registro.')
    return root.resolve()


def revision(root):
    manifest = root/'paje.json'
    modern_backend = root/'backend'/'router.py'
    if not manifest.is_file() and not modern_backend.is_file():
        return None
    import webapps
    if manifest.is_file() and root.parent == webapps.INSTALLED and root.name.startswith('.versao-'):
        # Installed copies are immutable. Updating publishes a new directory.
        return str(root)
    digest = hashlib.sha256(os.fsencode(root))
    files = []
    if manifest.is_file():
        files.extend([manifest, root/'requirements.txt', *sorted((root/'servidor').rglob('*.py'))])
    if modern_backend.is_file():
        files.extend([root/'app.json', root/'backend'/'requirements.txt', *sorted((root/'backend').rglob('*.py'))])
    for path in files:
        if path.is_relative_to(root) and path.resolve().is_relative_to(root.resolve()) and path.is_file():
            digest.update(os.fsencode(path.relative_to(root)))
            digest.update(path.read_bytes())
    return digest.hexdigest()


@dataclass
class Instance:
    key: str
    state: str = 'pendente'
    error: str = ''
    proc: object = None
    reader: object = None
    writer: object = None

    async def close(self):
        if self.writer:
            self.writer.close()
        if self.proc and self.proc.returncode is None:
            try:
                self.proc.kill()
            except ProcessLookupError:
                pass
            await self.proc.wait()


instances = {}
locks = {}


async def invalidate(ident):
    async with locks.setdefault(ident, asyncio.Lock()):
        old = instances.pop(ident, None)
        if old:
            await old.close()


def workspace_xorg(user):
    """Pass only the active desktop account's Xorg settings to its trusted worker."""
    try:
        marker = Path('/var/run/tribo-display-auth')
        marker_info = marker.lstat()
        if not stat.S_ISREG(marker_info.st_mode) or marker_info.st_uid != 0 or marker_info.st_mode & 0o077:
            return {}, []
        authority = Path(marker.read_text().strip())
        info = authority.lstat()
        if (not authority.is_absolute() or not stat.S_ISREG(info.st_mode)
                or info.st_uid != user.pw_uid or info.st_mode & 0o077):
            return {}, []
    except (OSError, ValueError):
        return {}, []
    groups = []
    try:
        video = grp.getgrnam('video')
        if user.pw_name in video.gr_mem and video.gr_gid != user.pw_gid:
            groups.append(video.gr_gid)
    except KeyError:
        pass
    return {'DISPLAY': ':0', 'XAUTHORITY': str(authority)}, groups


async def start(instance, root, ident):
    parent, child = socket.socketpair()
    try:
        opts = {}
        env = {'PATH':'/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', 'LANG':'C.UTF-8'}
        media_groups = []
        workspace_module = account_module(ident)
        if os.geteuid() == 0:
            user = pwd.getpwnam('nobody')
            if workspace_module:
                # Linked development code comes from the host-controlled read-only mount.
                import webapps
                linked = (root == webapps.SHARE/'app'/ident
                          and root.resolve() == root
                          and os.path.ismount(webapps.SHARE)
                          and os.statvfs(webapps.SHARE).f_flag & os.ST_RDONLY)
                if not linked:
                    receipt = root / '.origem-git.json'
                    origin = registry.validate(json.loads(receipt.read_text()))
                    if (root.parent != webapps.INSTALLED.resolve() or not root.name.startswith('.versao-')
                            or any(p.stat().st_uid != 0 or p.stat().st_mode & 0o022 for p in (root, receipt))
                            or origin['id'] != registry.POLICY['owners'][registry.POLICY['account_service']]
                            or origin['publicador'] != 'tribo-os' or origin.get('repositorio') != 'tribo-os/saci'):
                        raise ValueError('Origem não autorizada para o módulo de arquivos.')
                account = Path('/etc/saci-session-user').read_text().strip()
                user = pwd.getpwnam(account)
                if user.pw_uid < 1000 or user.pw_uid == 65534:
                    raise ValueError('Conta de desktop inválida.')
                graphics, media_groups = workspace_xorg(user)
                env.update(graphics)
            opts.update(user=user.pw_uid, group=user.pw_gid, extra_groups=media_groups)
        instance.proc = await asyncio.create_subprocess_exec(
            sys.executable, '-I', '-B', str(Path(__file__).with_name('domain_worker.py')),
            str(child.fileno()), str(root), *(['workspace'] if workspace_module else []),
            pass_fds=(child.fileno(),), **opts,
            env=env)
        instance.reader, instance.writer = await asyncio.open_connection(sock=parent, limit=2*LIMIT)
        ready = json.loads(await instance.reader.readline())
        if 'error' in ready:
            raise RuntimeError(ready['error'])
        instance.state = 'ativo'
    except BaseException:
        parent.close()
        raise
    finally:
        child.close()


async def status(ident):
    root = registry_entry(ident)
    key = await run_in_threadpool(revision, root)
    inst = instances.get(ident)
    if key is None:
        return {'estado':'somente interface'}
    if inst and key == inst.key:
        if inst.state == 'ativo' and inst.proc.returncode is not None:
            return {'estado':'aguardando reinício'}
        return {'estado':inst.state,'erro':inst.error}
    return {'estado':'pendente'}


def record_runtime_error(ident, root):
    import webapps
    receipt = root / '.origem-git.json'
    version_info = json.loads(receipt.read_text()) if receipt.is_file() else {}
    error = {'versao': version_info.get('versao'), 'revisao': str(root),
             'quando': datetime.now(timezone.utc).isoformat(),
             'motivo': 'Uma ação do aplicativo terminou com erro interno (HTTP 500).'}
    path = webapps.INSTALLED / ('.execucao-' + ident + '.json')
    with NamedTemporaryFile(mode='w', dir=path.parent, delete=False) as out:
        json.dump(error, out, ensure_ascii=False)
    os.replace(out.name, path)


async def dispatch(ident: str, path: str, request: Request):
    if ident!='service-workspace.files' or path!='media' or request.method!='GET':
        return await dispatch_worker(ident,path,request)
    # The unprivileged Workspace worker opens every block. No system paths in the API.
    from starlette.responses import StreamingResponse
    from urllib.parse import urlencode
    import re
    filename=request.query_params.get('path','')
    async def block(offset):
        query=urlencode(dict(path=filename,offset=offset)).encode()
        async def empty_body():
            return {'type':'http.request','body':b'', 'more_body':False}
        child=Request(dict(request.scope,query_string=query),receive=empty_body)
        response=await dispatch_worker(ident,path,child)
        if response.status_code!=200:
            raise HTTPException(response.status_code,'Mídia indisponível')
        return json.loads(response.body)
    header=request.headers.get('range','')
    match=re.fullmatch(r'bytes=([0-9]{0,16})-([0-9]{0,16})',header)
    if header and (not match or not any(match.groups())):
        raise HTTPException(416)
    first=await block(0)
    size=first['size']
    start,end=0,size-1
    if match:
        if match[1]:
            start=int(match[1])
            if match[2]:end=min(end,int(match[2]))
        else:
            start=max(0,size-int(match[2]))
    if start>end:
        return Response(status_code=416,headers={'Content-Range':f'bytes */{size}'})
    async def chunks():
        offset=start
        while offset<=end:
            part=first if not offset else await block(offset)
            if part['revision']!=first['revision']:return
            chunk=base64.b64decode(part['data'])[:end-offset+1]
            if not chunk:return
            yield chunk
            offset+=len(chunk)
    headers={'Accept-Ranges':'bytes','Content-Length':str(end-start+1),'Cache-Control':'private, no-store',
             'X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'"}
    if match:headers['Content-Range']=f'bytes {start}-{end}/{size}'
    return StreamingResponse(chunks(),status_code=206 if match else 200,media_type=first['mime'],headers=headers)


async def dispatch_worker(ident: str, path: str, request: Request):
    if ident.startswith('service-'):
        ident=provider(ident[8:])
    if account_module(ident) and path.startswith('gravacao/'):
        if (request.url.scheme != 'http' or request.url.netloc != '127.0.0.1:8000'
                or not request.client or request.client.host != '127.0.0.1'):
            raise HTTPException(403, 'A gravação está disponível na sessão gráfica local.')
    remote_music = getattr(request.state,'tribo_music_write',False) and ident==provider('media.music')
    remote_text = (getattr(request.state,'tribo_text_write',False) and account_module(ident)
                   and path=='edit' and request.method=='POST')
    remote_code = (path in ('edit','operacoes') and getattr(request.state,'tribo_code_write',None)==path
                   and account_module(ident) and request.method=='POST')
    remote_labels = (getattr(request.state,'tribo_note_labels',False) and ident==provider('workspace.files')
                     and path=='etiquetas/aplicar' and request.method=='POST')
    remote_workspace_action = (path in ('pacotes/leitura','relatorios/abertura') and request.method=='POST'
                               and account_module(ident) and getattr(request.state,'tribo_workspace_action',None)==path)
    remote_write = remote_music or remote_text or remote_code or remote_labels or remote_workspace_action
    remote_read = getattr(request.state,'tribo_app_read',False) and request.method in ('GET','HEAD')
    if not remote_write and not remote_read and request.headers.get('origin') not in (None, request.app.state.media_origin, str(request.base_url).rstrip('/')):
        raise HTTPException(403)
    if account_module(ident) and not remote_write and not remote_read and (not request.client or request.client.host != '127.0.0.1' or request.url.hostname != '127.0.0.1'):
        raise HTTPException(403)
    if account_module(ident) and not remote_write and request.method not in ('GET','HEAD'):
        if request.headers.get('origin') not in (request.app.state.media_origin, str(request.base_url).rstrip('/')) or request.headers.get('content-type','').split(';')[0] != 'application/json':
            raise HTTPException(403)
    root = registry_entry(ident)
    parts = []
    length = 0
    async for chunk in request.stream():
        length += len(chunk)
        if length > LIMIT:
            raise HTTPException(413)
        parts.append(chunk)
    body=b''.join(parts)
    if ident and (ident.startswith('tribo-os--') or ident=='saci') and Path('/etc/saci-desktop').is_file():
        from painel.desktop import enforce
        await run_in_threadpool(enforce,ident,request.method,path,request.url.query,body)
    packet = dict(method=request.method, path='/'+path, query=request.url.query,
                  headers=[(k.decode('latin1'),v.decode('latin1')) for k,v in request.headers.raw
                           if k not in (b'authorization',b'cookie',b'proxy-authorization')],
                  body=base64.b64encode(body).decode())
    async with locks.setdefault(ident, asyncio.Lock()):
        root = registry_entry(ident)
        key = await run_in_threadpool(revision,root)
        inst = instances.get(ident)
        if inst and (key != inst.key or (inst.state=='ativo' and inst.proc.returncode is not None)):
            await inst.close()
            instances.pop(ident)
            inst = None
        if not key:
            raise HTTPException(404,'Aplicativo sem módulo Python.')
        if not inst:
            inst = instances[ident] = Instance(key)
        if inst.state == 'falho':
            raise HTTPException(503,inst.error)
        try:
            async with asyncio.timeout(TIMEOUT):
                if inst.state == 'pendente':
                    await start(inst,root,ident)
                inst.writer.write(json.dumps(packet).encode()+b'\n')
                await inst.writer.drain()
                data=json.loads(await inst.reader.readline())
                if data.get('uncaught_exception') is True:
                    try:
                        await run_in_threadpool(record_runtime_error, ident, root)
                    except (OSError, ValueError):
                        logging.exception('Falha ao registrar erro de execução de %s', ident)
                response=Response(base64.b64decode(data['body']),status_code=data['status'])
                response.raw_headers=[(k.encode('latin1'),v.encode('latin1')) for k,v in data['headers']
                                      if k.lower() not in ('set-cookie','access-control-allow-origin','access-control-allow-credentials')]
                content_type=response.headers.get('content-type','').split(';')[0].lower()
                if content_type not in ('application/json','text/plain','application/octet-stream') and not content_type.endswith('+json'):
                    response.headers['content-type']='application/octet-stream'
                response.headers['Content-Security-Policy'] = "sandbox; default-src 'none'"
                response.headers['X-Content-Type-Options'] = 'nosniff'
                return response
        except (Exception, asyncio.CancelledError) as exc:
            importing = inst.state == 'pendente'
            await inst.close()
            if importing:
                inst.state = 'falho'
                inst.error = str(exc)[:250] or 'Tempo de carregamento excedido.'
            else:
                instances.pop(ident,None)
            if isinstance(exc,asyncio.CancelledError):
                raise
            logging.warning('Módulo %s indisponível: %s',ident,exc)
            raise HTTPException(503, inst.error or 'Módulo interrompido. A próxima chamada reinicia o processo.') from exc


def attach(api, media_origin):
    from fastapi import FastAPI
    from starlette.middleware.cors import CORSMiddleware
    domains=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
    domains.state.media_origin=media_origin
    domains.add_middleware(CORSMiddleware,allow_origins=[media_origin],allow_credentials=True,allow_methods=['*'],allow_headers=['Content-Type','Range'],expose_headers=['X-Media-Length','X-Media-Type'])
    domains.add_api_route('/{ident}/{path:path}',dispatch,methods=['GET','HEAD','POST','PUT','PATCH','DELETE'])
    api.mount('/api/apps',domains)
    keepalive=None
    async def scheduled_module():
        # Saci is normally lazy. A configured schedule must also run when the
        # desktop is logged in and its file-manager window has never been opened.
        while True:
            try:
                if Path('/etc/saci-desktop').is_file() and Path('/var/run/tribo-session-active').is_file():
                    account=Path('/etc/saci-session-user').read_text().strip()
                    home=Path(pwd.getpwnam(account).pw_dir)
                    config=home/'.config/paje/saci-remotes/backup.json'
                    schedule=config.is_file() and not config.is_symlink() and config.stat().st_size<=16384 and json.loads(config.read_text()).get('schedule_hours',0)
                    share=Path('/mnt/saci-apps')
                    demo=os.path.ismount(share) and bool(os.statvfs(share).f_flag & os.ST_RDONLY) and (share/'amostras-multimidia/request.json').is_file()
                    if schedule or demo:
                        ident=provider(registry.POLICY['account_service'])
                        async with locks.setdefault(ident,asyncio.Lock()):
                            current=instances.get(ident)
                            if not current or (current.state=='ativo' and current.proc.returncode is not None):
                                if current:await current.close()
                                root=registry_entry(ident)
                                key=await run_in_threadpool(revision,root)
                                inst=instances[ident]=Instance(key)
                                try:
                                    async with asyncio.timeout(TIMEOUT):await start(inst,root,ident)
                                except Exception:
                                    await inst.close();instances.pop(ident,None)
            except Exception:
                logging.warning('Não foi possível iniciar o módulo de backup agendado.')
            await asyncio.sleep(30)
    async def begin():
        nonlocal keepalive
        keepalive=asyncio.create_task(scheduled_module())
    api.router.add_event_handler('startup',begin)
    async def stop():
        if keepalive:
            keepalive.cancel()
            try:await keepalive
            except asyncio.CancelledError:pass
        for ident in list(instances):
            await invalidate(ident)
    api.router.add_event_handler('shutdown',stop)
