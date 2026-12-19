"""Ponte local da conta gráfica. Cada conexão possui um único grupo de processos."""
import asyncio
import configparser
import json
import sqlite3
from contextlib import closing
import re
from contextlib import suppress
import hmac
import os
from pathlib import Path
import pwd
import secrets
import time
import sys
from importlib.util import find_spec
import shlex
import signal
import socket
import tempfile

from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
import uvicorn

ROOT = Path(__file__).resolve().parent
TERMINAL_ID = 'tribo-os--46e84829dab14474aef30cfd8e479756'
PROGRAMS = {'firefox': '/usr/local/lib/firefox/firefox'}
XPRA = '/usr/local/bin/xpra'
desktop = 'http://127.0.0.1:8000'
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
tickets = {}
active = {}  # key -> (program, profile slot)


class SessionGate:
    """Stop bridge traffic when its desktop authorization is revoked."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] not in ('http', 'websocket'):
            return await self.app(scope, receive, send)
        path = Path('/var/run/tribo-session-generation')
        def generation():
            try:
                return path.read_bytes()
            except FileNotFoundError:
                return b''
        initial = generation()
        if not initial:
            if scope['type'] == 'websocket':
                await send({'type':'websocket.close','code':1008})
            else:
                await send({'type':'http.response.start','status':401,'headers':[]})
                await send({'type':'http.response.body','body':b''})
            return
        if scope['type'] == 'http':
            return await self.app(scope, receive, send)
        task = asyncio.create_task(self.app(scope, receive, send))
        try:
            while not task.done():
                await asyncio.wait({task}, timeout=.2)
                if generation() != initial and not task.done():
                    task.cancel()
                    with suppress(asyncio.CancelledError):
                        await task
                    with suppress(RuntimeError, OSError):
                        await send({'type':'websocket.close','code':1008})
                    return
            await task
        finally:
            if not task.done():
                task.cancel()
                with suppress(asyncio.CancelledError):
                    await task


app.add_middleware(SessionGate)


def local(request):
    return (request.client and request.client.host == '127.0.0.1' and
            request.headers.get('host') == authority)


@app.middleware('http')
async def restrict(request, next_handler):
    from fastapi.responses import Response
    if not local(request):
        return Response(status_code=403)
    response = await next_handler(request)
    response.headers['Referrer-Policy'] = 'no-referrer'
    response.headers['Content-Security-Policy'] = 'frame-ancestors '+desktop+' '+origin
    return response


@app.get('/')
def viewer():
    return FileResponse(ROOT/'viewer.html', headers={'Cache-Control':'no-store'})


def command_for(program):
    if program in PROGRAMS:
        return [PROGRAMS[program]]
    if not program.startswith('port-'):
        raise ValueError('Aplicativo desconhecido.')
    name = program[5:]
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.+-]{0,180}',name):
        raise ValueError('Nome de pacote inválido.')
    # O registro publicado para a conta gráfica contém somente IDs de pacotes.
    registry = Path('/var/db/saci-port-apps')
    if not registry.is_file() or name not in registry.read_text().splitlines():
        raise ValueError('Instale o aplicativo pela loja.')
    with closing(sqlite3.connect((ROOT.parent/'ports.sqlite').as_uri()+'?mode=ro&immutable=1',uri=True)) as db:
        row=db.execute('SELECT desktop FROM app WHERE id=?',(name,)).fetchone()
    if not row or not row[0] or Path(row[0]).name != row[0]:
        raise ValueError('Sem entrada gráfica registrada.')
    entry=Path('/usr/local/share/applications')/row[0]
    config=configparser.ConfigParser(interpolation=None, strict=False)
    if not entry.is_file() or entry.stat().st_uid!=0:
        raise ValueError('Entrada gráfica ausente no sistema instalado.')
    config.read(entry,encoding='utf-8')
    spec=config['Desktop Entry']
    if spec.get('Type')!='Application' or spec.getboolean('Terminal',fallback=False):
        raise ValueError('O pacote exige uma sessão de terminal.')
    cmd=shlex.split(spec['Exec'])
    binary=Path(cmd[0])
    if not binary.is_absolute(): binary=Path('/usr/local/bin')/binary
    binary=binary.resolve()
    if not binary.is_relative_to('/usr/local') or binary.name in {'env','sh','bash','zsh','csh','sudo','doas'}:
        raise ValueError('Este lançador precisa de integração específica.')
    args=[word for word in cmd[1:] if word not in ('%f','%F','%u','%U','%i','%c','%k')]
    if any('%' in arg for arg in args) or not binary.is_file() or binary.stat().st_uid!=0:
        raise ValueError('O lançador possui parâmetros incompatíveis.')
    return [str(binary),*args]


@app.post('/abrir/{program}')
async def issue(program: str, request: Request):
    if (request.headers.get('origin') != origin or
        not hmac.compare_digest(request.headers.get('authorization',''), 'Bearer '+token)):
        raise HTTPException(403)
    try:
        child = command_for(program)
    except (ValueError, KeyError, OSError, configparser.Error) as exc:
        raise HTTPException(409,str(exc)) from exc
    if not all(os.access(path, os.X_OK) for path in (XPRA, child[0], '/usr/local/bin/Xvfb')):
        raise HTTPException(409, 'Instale este aplicativo em Loja → Componentes.')
    now=asyncio.get_running_loop().time()
    for expired in [key for key,ticket in tickets.items() if ticket[1]<now]:
        del tickets[expired]
    if len(active)+len(tickets)>=8: raise HTTPException(409,'Feche uma das oito sessões gráficas abertas.')
    occupied={slot for name,slot in active.values() if name==program}
    occupied.update(ticket[3] for ticket in tickets.values() if ticket[0]==program)
    if occupied and program!='firefox':
        raise HTTPException(409, 'Esta aplicação já possui uma sessão aberta.')
    slot=next(i for i in range(8) if i not in occupied)
    key = secrets.token_hex(32)
    tickets[key] = (program, now+60, child, slot)
    return {'path':f'/tela/{program}/{key}'}


async def relay(ws, reader, writer, proc):
    async def to_x():
        while True:
            data = await ws.receive_bytes()
            writer.write(data)
            await writer.drain()

    async def to_web():
        while chunk := await reader.read(65536):
            await ws.send_bytes(chunk)

    tasks = [asyncio.create_task(fn()) for fn in (to_x, to_web, proc.wait)]
    try:
        await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        writer.close()
        with suppress(OSError):
            await writer.wait_closed()


async def terminate(proc):
    if proc.stdin is not None:
        proc.stdin.close()
    # O líder desta sessão nasceu com setsid(). Nunca procurar processos por nome.
    if proc.returncode is None:
        try:
            await asyncio.wait_for(proc.wait(), 5)
            return
        except asyncio.TimeoutError:
            pass
        with suppress(ProcessLookupError):
            os.killpg(proc.pid, signal.SIGTERM)
        try:
            await asyncio.wait_for(proc.wait(), 5)
        except asyncio.TimeoutError:
            with suppress(ProcessLookupError):
                os.killpg(proc.pid, signal.SIGKILL)
            await proc.wait()


@app.websocket('/tela/{program}/{key}')
async def screen(ws: WebSocket, program: str, key: str):
    ticket = tickets.get(key)
    if (not local(ws) or ws.headers.get('origin') != origin or not ticket or
        ticket[0]!=program or ticket[1] < asyncio.get_running_loop().time()
        or key in active or 'binary' not in ws.scope['subprotocols']):
        await ws.close(code=1008)
        return
    del tickets[key]
    active[key]=(program,ticket[3])
    try:
        await ws.accept(subprotocol='binary')
        with tempfile.TemporaryDirectory(dir=runtime) as directory:
            path = Path(directory)
            sock = path/'x'
            home = Path(pwd.getpwuid(os.geteuid()).pw_dir)
            workspace = home.parent/'Workspace' if home.name == 'system' else home/'pajeWorkspace'
            child = list(ticket[2])
            if program == 'firefox':
                profile = home/'.local/share/paje/curupira'/('firefox' if ticket[3]==0 else f'firefox-{ticket[3]+1}')
                profile.mkdir(mode=0o700, parents=True, exist_ok=True)
                # Perfil exclusivo do Curupira. O FreeBSD entrega a saída da
                # placa local pelo OSS, inclusive a placa USB da VM.
                if sys.platform.startswith('freebsd'):
                    font_prefs=''
                    font_helper=ROOT.parent/'tribo_fonts.py'
                    if font_helper.is_file():
                        proc=await asyncio.create_subprocess_exec(sys.executable,'-I',str(font_helper),'prefs',
                            stdout=asyncio.subprocess.PIPE,env={'HOME':str(home),'LC_ALL':'C.UTF-8'})
                        font_prefs=(await proc.communicate())[0].decode()
                    (profile/'user.js').write_text(
                        'user_pref("media.cubeb.backend", "oss");\n'
                        'user_pref("browser.startup.homepage_override.mstone", "ignore");\n'
                        'user_pref("browser.download.folderList", 2);\n'
                        f'user_pref("browser.download.dir", "{workspace}/Downloads");\n'
                        'user_pref("browser.startup.firstrunSkipsHomepage", true);\n' + font_prefs
                    )
                child.extend(['--no-remote','--new-instance','--profile',str(profile), 'about:blank'])
            env = {k:v for k,v in os.environ.items() if k in
                   ('PATH','LANG','LC_ALL','USER','LOGNAME','FONTCONFIG_FILE','FONTCONFIG_PATH')}
            env.update(XPRA_OPAQUE_REGION='0', XPRA_IBUS='0', HOME=str(home), WORKSPACE=str(workspace), XDG_CONFIG_HOME=str(home/'.config'), XDG_CACHE_HOME=str(home/'.cache'), XDG_DATA_HOME=str(home/'.local/share'), XDG_STATE_HOME=str(home/'.local/state'), XDG_RUNTIME_DIR=directory,
                       XPRA_DEFAULT_CONF_DIRS=directory, XPRA_USER_CONF_DIRS=directory, XPRA_SYSTEM_CONF_DIRS=directory,
                       XPRA_SOCKET_DIR=directory, XPRA_SOCKET_DIRS=directory, XAUTHORITY=str(path/'auth'))
            args = [XPRA,'start','--daemon=no','--mdns=no','--html=off','--webcam=no','--notifications=no','--dbus-control=no','--dbus-launch=/bin/sh '+shlex.quote(str(ROOT/'iniciar-bus.sh')),
                    '--bind='+str(sock),'--socket-dirs='+directory,'--socket-permissions=600',
                    '--start-new-commands=no','--file-transfer=no','--printing=no','--open-files=no',
                    '--clipboard=no','--speaker=off','--microphone=off','--pulseaudio=no',
                    '--exit-with-children=yes','--terminate-children=yes','--exit-with-client=yes',
                    '--xvfb=/usr/local/bin/Xvfb -screen 0 1920x1080x24 -auth $XAUTHORITY -nolisten tcp -noreset +extension Composite',
                    '--start-child='+shlex.join(child)]
            # Compartilhar apenas texto entre as duas telas locais da mesma conta.
            if program=='firefox' and os.environ.get('DISPLAY','').startswith(':'):
                helper=[sys.executable,'-I',str(ROOT/'area_transferencia.py'),
                        os.environ['DISPLAY'],os.environ.get('XAUTHORITY') or str(home/'.Xauthority')]
                args.append('--start='+shlex.join(helper))
            if sys.platform.startswith('freebsd'):
                args = [sys.executable,'-I',str(ROOT/'processo.py'),*args]
            proc = await asyncio.create_subprocess_exec(*args, env=env, cwd=workspace if workspace.is_dir() else home, start_new_session=True,
                                                        stdin=asyncio.subprocess.PIPE)
            try:
                for _ in range(200):
                    if proc.returncode is not None:
                        raise RuntimeError('Xpra encerrou antes de abrir a aplicação.')
                    try:
                        reader, writer = await asyncio.open_unix_connection(sock)
                        break
                    except (FileNotFoundError, ConnectionRefusedError):
                        await asyncio.sleep(.1)
                else:
                    raise TimeoutError('Xpra não iniciou a tempo.')
                await relay(ws, reader, writer, proc)
            finally:
                await terminate(proc)
    finally:
        active.pop(key,None)
        with suppress(RuntimeError, OSError, WebSocketDisconnect):
            await ws.close()


@app.websocket('/terminal-ws/{name}')
async def terminal_socket(ws: WebSocket, name: str):
    if not local(ws) or ws.headers.get('origin') != origin or os.geteuid() == 0:
        await ws.close(code=1008)
        return
    await ws.accept()
    try:
        auth = await asyncio.wait_for(ws.receive_json(), 5)
        if not isinstance(auth, dict) or not isinstance(auth.get('token'), str) or not hmac.compare_digest(auth['token'], token):
            await ws.close(code=1008)
            return
        from terminal_web import run
        await run(ws, name, terminal_package())
    except (OSError, ValueError, TimeoutError, WebSocketDisconnect):
        return
    finally:
        with suppress(RuntimeError, WebSocketDisconnect):
            await ws.close()


ui_css = ROOT.parent/'ui/paje-ui/css'
if not ui_css.is_dir():
    ui_css = ROOT.parents[1]/'web/paje-ui/css'
app.mount('/paje-ui/css', StaticFiles(directory=ui_css))


def terminal_package():
    apps = Path('/var/db/saci-webapps').resolve(strict=True)
    package = (apps / TERMINAL_ID).resolve(strict=True)
    if package.parent != apps or package.stat().st_uid != 0:
        raise ValueError('Local inválido do Terminal')
    receipt = json.loads((package / '.origem-git.json').read_text())
    if receipt.get('id') != TERMINAL_ID or receipt.get('publicador') != 'tribo-os':
        raise ValueError('Origem inválida do Terminal')
    return package


@app.get('/terminal', include_in_schema=False)
def terminal_home():
    return RedirectResponse('/terminal/')


@app.get('/terminal/{asset:path}', include_in_schema=False)
def terminal_asset(asset: str):
    rel = Path(asset or 'index.html')
    if any(part.startswith('.') or part == 'servidor' for part in rel.parts) or rel.suffix not in {
        '.html', '.css', '.js', '.json', '.svg', '.png', '.woff', '.woff2', '.ttf', '.wasm', '.map',
    }:
        raise HTTPException(404)
    try:
        package = terminal_package()
        file = (package / rel).resolve(strict=True)
        if not file.is_relative_to(package) or not file.is_file():
            raise ValueError()
    except (OSError, ValueError):
        if not asset:
            return FileResponse(ui_css.parent.parent/'terminal-indisponivel.html', status_code=503)
        raise HTTPException(404) from None
    return FileResponse(file, headers={'Cache-Control': 'no-cache'})

app.mount('/cliente', StaticFiles(directory=ROOT/'cliente',html=True))

if __name__ == '__main__':
    if os.geteuid() == 0:
        raise SystemExit('Conta root recusada.')
    listener = socket.socket(fileno=int(os.environ.pop('PAJE_FD')))
    os.set_inheritable(listener.fileno(), False)
    host, port = listener.getsockname()
    if host != '127.0.0.1':
        raise SystemExit('Escuta fora do loopback.')
    authority = f'{host}:{port}'
    origin = 'http://'+authority
    token = os.environ.pop('PAJE_TOKEN')
    runtime = os.environ.pop('PAJE_RUNTIME')
    # O pacote WebSocket pode ser instalado pela loja após o boot.
    if find_spec('websockets') is None:
        sys.path.insert(0, str(ROOT/'vendor/websockets-15.0.1-py3-none-any.whl'))
    uvicorn.run(app,fd=listener.fileno(),proxy_headers=False,access_log=False,log_level='warning')
