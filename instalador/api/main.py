"""Read-only installer API, serving the bundled UI and validating its selections."""
import os
from pathlib import Path
import platform
import re
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, SecretStr
from typing import Literal
import tempfile
import pwd

from fastapi.openapi.docs import get_swagger_ui_html, get_redoc_html, get_swagger_ui_oauth2_redirect_html

app = FastAPI(title='Tribo OS', docs_url=None, redoc_url=None)

from desktop_auth import authorized, router as session_router
app.include_router(session_router)
from install_remote import attach as attach_remote
attach_remote(app)
from installer_bootstrap import router as bootstrap_router, wizard_asset
app.include_router(bootstrap_router)

@app.middleware('http')
async def session_boundary(request, call_next):
    if request.url.scheme == 'https' and Path('/etc/saci-desktop').is_file():
        # tribo_web authenticated this request before the kiosk boundary.
        return await call_next(request)
    path = request.url.path
    # The login stylesheet already uses these bundled public font faces.
    bundled_fonts = {'inter', 'jetbrainsmono', 'manrope', 'outfit', 'lora', 'firacode'}
    if request.method in ('GET', 'HEAD') and path in {
            f'/paje-ui/fonts/{family}/regular.ttf' for family in bundled_fonts}:
        return await call_next(request)
    if Path('/etc/saci-desktop').is_file() and Path('/var/run/tribo-session-active').exists():
        try:
            session_user = Path('/etc/saci-session-user').read_text().strip()
            guest = session_user == 'visitante' or pwd.getpwnam(session_user).pw_shell == '/usr/sbin/nologin'
        except (KeyError, OSError):
            guest = True
        if guest and path != '/api/status':
            return JSONResponse({'detail':'guest_network_only'},status_code=403)
    app_api = (
        path == '/api/volumes'
        or path.startswith(('/api/apps/','/api/leitor/'))
        or path == '/api/loja/apps/compatibilidade'
        or path.startswith('/api/paje/app-services')
        or path.startswith('/api/nvidia-smi/')
    )
    origin_hdr = request.headers.get('origin')
    if (app_api and request.method == 'OPTIONS'
            and origin_hdr == 'http://127.0.0.1:8001'
            and request.headers.get('access-control-request-method')):
        return JSONResponse({}, status_code=200, headers={
            'Access-Control-Allow-Origin': origin_hdr,
            'Access-Control-Allow-Credentials': 'true',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': request.headers.get('access-control-request-headers', 'Content-Type'),
        })

    if Path('/etc/saci-desktop').is_file() and not authorized(request):
        public = {'/api/status','/api/boot/ready','/api/settings/accounts','/api/settings/login','/tribo-mark.svg',
                  '/paje-branding/output/wallpapers/master/paje_dark_tribal.png','/login/','/login/login.js','/login/login.css'}
        path=request.url.path
        if path in {'/api/session/start','/api/session/unlock','/login/start.html','/login/start.js'}:
            return await call_next(request)
        if Path('/var/run/tribo-session-active').exists() and not path.startswith('/api/'):
            return await call_next(request)
        if path == '/api/settings/accounts' and Path('/var/run/tribo-session-active').exists():
            return JSONResponse({'detail':'login_required'},status_code=401)
        if path == '/api/saci/power':
            ticket=Path('/var/run/tribo-greeter/challenge')
            if ticket.is_file() and hmac.compare_digest(ticket.read_bytes(), request.headers.get('x-tribo-greeter','').encode()):
                return await call_next(request)
        if path not in public and not path.startswith('/paje-ui/css/'):
            return JSONResponse({'detail':'login_required'},status_code=401)
    response = await call_next(request)
    if app_api and origin_hdr == 'http://127.0.0.1:8001':
        response.headers['Access-Control-Allow-Origin'] = origin_hdr
        response.headers['Access-Control-Allow-Credentials'] = 'true'
    return response

@app.get('/docs', include_in_schema=False)
def swagger():
    return get_swagger_ui_html(openapi_url=app.openapi_url, title='Tribo OS · API',
        swagger_js_url='/docs-assets/swagger-ui-bundle.js', swagger_css_url='/docs-assets/swagger-ui.css',
        swagger_favicon_url='/docs-assets/favicon-32x32.png', oauth2_redirect_url='/docs/oauth2-redirect', swagger_ui_parameters={'validatorUrl': None})

@app.get('/docs/oauth2-redirect', include_in_schema=False)
def oauth_redirect():
    return get_swagger_ui_oauth2_redirect_html()

@app.get('/redoc', include_in_schema=False)
def redoc():
    return get_redoc_html(openapi_url=app.openapi_url, title='Tribo OS · Referência',
        redoc_js_url='/docs-assets/redoc.standalone.js', redoc_favicon_url='/docs-assets/favicon-32x32.png',
        with_google_fonts=False)


@app.exception_handler(RequestValidationError)
async def invalid_fields(request, exc):
    # Pydantic includes the input in each error, which can contain credentials.
    return JSONResponse(status_code=422, content={'detail': [
        {key: error[key] for key in ('loc', 'msg', 'type')} for error in exc.errors()
    ]})


def available_uid():
    used = {user.pw_uid for user in pwd.getpwall() if user.pw_name != 'kiosk'}
    for uid in range(1001, 60001):
        if uid not in used:
            return uid
    raise HTTPException(409, 'No available user ID')

class Account(BaseModel):
    username: str = Field(min_length=1, max_length=32, pattern=r'^[a-z_][a-z0-9_-]*$')
    full_name: str = Field(min_length=1, max_length=128)
    hostname: str = Field(min_length=1, max_length=63, pattern=r'^[a-zA-Z0-9][a-zA-Z0-9-]*$')
    uid: int | None = Field(default=None, ge=1000, le=60000)
    primary_group: str = ''
    extra_groups: str = 'wheel,video,operator,dialer,network,realtime,webcamd,podman,docker'
    login_class: str = 'default'
    shell: str = '/bin/sh'
    home: str = ''
    mode: str = ''
    locked: bool = False
    keyboard: str = Field(default='br', min_length=2, max_length=16, pattern=r'^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$')

class SetupAccount(Account):
    password: SecretStr = Field(min_length=8, max_length=128)

password = None

@app.get('/api/status')
def status():
    return {'status':'ok','product':'Tribo OS Installer','stage':'visual-validation','installation_enabled':False}

@app.get('/api/system')
def system():
    from tribo_metrics import sample
    base = {'os':platform.system(),'release':platform.release(),'architecture':platform.machine()}
    return base | sample()[0] if Path('/etc/saci-desktop').exists() else base


@app.get('/api/system/processes')
def system_processes(limit: int = 10):
    from tribo_metrics import sample
    return {'processes':sample()[1][:max(1,min(limit,50))]}

@app.post('/api/validate/account')
def validate_account(account: Account):
    if account.uid is None:
        account.uid = available_uid()
    account.mode = (account.mode or '0750').zfill(4)
    if account.username in {'root','toor','sacidev','_sacigui'}:
        raise HTTPException(422,'Reserved system account')
    def existing_user(key, lookup):
        try: return lookup(key)
        except KeyError: return None
    for record in (existing_user(account.username, pwd.getpwnam),
                   existing_user(account.uid, pwd.getpwuid) if account.uid is not None else None):
        if record and record.pw_name != 'kiosk':
            raise HTTPException(422,'Account name or UID already in use')
    if any(c in account.full_name for c in ':\n\r\x00') or not account.full_name.strip():
        raise HTTPException(422,'Invalid full name')
    if not re.fullmatch(r'[A-Za-z0-9_][A-Za-z0-9_-]*', account.login_class):
        raise HTTPException(422,'Invalid login class')
    if platform.system() == 'FreeBSD' and not re.search(r'^(?:[^:#\n]+\|)*'+re.escape(account.login_class)+r'(?:\||:)',Path('/etc/login.conf').read_text(), re.M):
        raise HTTPException(422,'Unknown login class')
    if account.shell not in {'/bin/sh','/bin/csh','/bin/tcsh','/usr/sbin/nologin'}:
        raise HTTPException(422,'Unsupported shell')
    if account.username == 'visitante' or account.locked or account.shell == '/usr/sbin/nologin':
        raise HTTPException(422, 'The first account must allow administrator login')
    if (account.primary_group or account.username) == 'wheel':
        raise HTTPException(422, 'Use wheel as an additional group, not the primary group')
    groups = list(dict.fromkeys(['wheel', *account.extra_groups.replace(',', ' ').split()]))
    account.extra_groups = ','.join(groups)
    for group in [account.primary_group, *groups]:
        if group and not re.fullmatch(r'[a-z_][a-z0-9_-]*',group):
            raise HTTPException(422,'Invalid group name')
    if account.home and not re.fullmatch(r'/home/[a-zA-Z0-9_-]+',account.home):
        raise HTTPException(422,'Invalid home path')
    if account.mode and not re.fullmatch(r'07[0145][0145]',account.mode):
        raise HTTPException(422,'Invalid home mode')
    return {'valid':True,'account':account.model_dump(exclude={'password'}) | {'home':account.home or '/home/'+account.username,'primary_group':account.primary_group or account.username}}

@app.get('/api/validate/timezone')
def validate_timezone(value: str):
    try: ZoneInfo(value)
    except (ValueError, ZoneInfoNotFoundError): raise HTTPException(422,'Unknown timezone')
    return {'valid':True,'timezone':value}

# One local installation session per single-worker ISO process.
import asyncio
import json
from typing import Literal
from fastapi.responses import StreamingResponse

class Language(BaseModel):
    locale: Literal['pt-BR','en-US','es-ES']

class Location(BaseModel):
    timezone: str

class DiskPlan(BaseModel):
    name: str
    identity: str
    mode: Literal['erase','preserve','preserve_workspace']
    root_gb: int | None = None

class InstallChoices(BaseModel):
    theme: Literal['light','dark'] = 'dark'
    confirmation: str = ''
    acknowledged: bool = False

class Licenses(BaseModel):
    acknowledged: bool

steps = ('language','welcome','location','account','disk','licenses','review')
configuration = {}
current = 0
revision = 0
changed = asyncio.Condition()

def snapshot():
    return {'default_uid':available_uid(), 'step':steps[current], 'index':current, 'revision':revision,
            'configuration':dict(configuration)}

async def advance(step, values):
    global current, revision
    async with changed:
        if steps[current] != step:
            raise HTTPException(409, detail={'expected':steps[current]})
        configuration[step] = values
        current += 1
        revision += 1
        changed.notify_all()
        return snapshot()

@app.get('/api/setup')
async def setup():
    return snapshot()

@app.post('/api/setup/language')
async def language(value: Language):
    return await advance('language',value.model_dump())

class Welcome(BaseModel):
    app_profiles: list[str] = Field(default_factory=list)

@app.post('/api/setup/welcome')
async def welcome(value: Welcome | None = None):
    valid = {'desktop', 'design', 'video', 'audio', 'office', 'dev', 'cad', 'gaming'}
    profs = [p for p in (value.app_profiles if value else []) if p in valid]
    return await advance('welcome', {'app_profiles': profs})

@app.post('/api/setup/location')
async def location(value: Location):
    validate_timezone(value.timezone)
    return await advance('location',value.model_dump())

@app.post('/api/setup/account')
async def account(value: SetupAccount):
    global password
    if any(c in value.password.get_secret_value() for c in '\r\n\x00'):
        raise HTTPException(422,'Invalid password')
    state = await advance('account', validate_account(value)['account'])
    password = value.password
    return state

from install_targets import inventory

def viable_disk(mode, name, identity):
    return subprocess.run(['/bin/sh','/usr/local/sbin/saci-install-lab',mode,name,identity,'--probe'],
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0

@app.get('/api/setup/disk/options')
def disk_options():
    disks = inventory()
    for disk in disks:
        disk['preserve'] = viable_disk('preserve', disk['name'], disk['identity'])
    return {'disks': disks}

@app.post('/api/setup/disk')
async def disk(value: DiskPlan):
    if not viable_disk(value.mode, value.name, value.identity):
        raise HTTPException(422,'Selected disk unavailable or layout incompatible')
    return await advance('disk',value.model_dump())

@app.post('/api/setup/licenses')
async def licenses(value: Licenses):
    if not value.acknowledged:
        raise HTTPException(422,'Acknowledgement required')
    return await advance('licenses',value.model_dump())

@app.post('/api/setup/back')
async def back():
    global current, revision, password
    async with changed:
        if installation is not None: raise HTTPException(409,'Installation started')
        if not current:
            raise HTTPException(409,'Already at first step')
        current -= 1
        if current <= steps.index('account'): password = None
        for key in steps[current:]:
            configuration.pop(key,None)
        revision += 1
        changed.notify_all()
        return snapshot()

@app.get('/api/setup/events')
async def events():
    async def stream():
        seen = -1
        while True:
            async with changed:
                try:
                    await asyncio.wait_for(changed.wait_for(lambda: revision != seen),15)
                except asyncio.TimeoutError:
                    pass
                state = snapshot()
            if state['revision'] != seen:
                seen = state['revision']
                yield f'id: {seen}\ndata: {json.dumps(state)}\n\n'
            else:
                yield ': heartbeat\n\n'
    return StreamingResponse(stream(),media_type='text/event-stream',
                             headers={'Cache-Control':'no-cache'})

import hmac
import subprocess
from fastapi import Header, Request
installation = None

def _install_token():
    try:
        return Path('/usr/local/etc/saci-install-token').read_text().strip()
    except OSError:
        return ''

def authorize_action(request, authorization, confirmation):
    kiosk_confirmation = (
        request.client is not None and request.client.host == '127.0.0.1'
        and request.headers.get('origin') == 'http://127.0.0.1:8000'
        and request.headers.get('sec-fetch-site') == 'same-origin'
        and request.headers.get('x-saci-confirm') == confirmation
    )
    # Instalação remota (fora do quiosque) só com um token gravado na mídia de
    # teste em /usr/local/etc/saci-install-token. O repositório não traz esse
    # arquivo: sem ele, apenas o navegador do próprio quiosque instala.
    remote_token = _install_token()
    remote_ok = bool(remote_token) and hmac.compare_digest(authorization.encode(), ('Bearer ' + remote_token).encode())
    if request.scope.get('tribo.remote') and request.headers.get('x-saci-confirm') == confirmation:
        return
    if not kiosk_confirmation and not remote_ok:
        raise HTTPException(403)

@app.post('/api/setup/install')
async def install(request: Request, choices: InstallChoices = InstallChoices(), authorization: str = Header(default='')):
    global installation, password
    authorize_action(request, authorization, 'erase-lab-target')
    if current != 6 or not configuration.get('licenses',{}).get('acknowledged'):
        raise HTTPException(409,'Review the selected installation plan first')
    mode = configuration.get('disk', {}).get('mode')
    locale = configuration.get('language', {}).get('locale')
    tokens = {'pt-BR': {'erase':'APAGAR','preserve':'INSTALAR','preserve_workspace':'LIMPAR'},
              'en-US': {'erase':'ERASE','preserve':'INSTALL','preserve_workspace':'RESET'},
              'es-ES': {'erase':'BORRAR','preserve':'INSTALAR','preserve_workspace':'LIMPIAR'}}
    expected = tokens.get(locale, {}).get(mode)
    if not choices.acknowledged or not expected or choices.confirmation.strip().upper() != expected:
        raise HTTPException(422, 'Confirm the exact disk plan')
    if installation is not None and installation.poll() != 12:
        raise HTTPException(409,'Already started')
    if password is None:
        raise HTTPException(422,'Enter the account password again')
    target = configuration['disk']
    if not viable_disk(mode, target['name'], target['identity']):
        raise HTTPException(409, 'Selected disk changed. Review the target disk.')
    # Pass the plan through an anonymous file descriptor, outside argv, logs and SSE.
    with tempfile.TemporaryFile() as plan, open('/tmp/saci-install.log','wb') as log:
        plan.write(json.dumps(dict(configuration, theme=choices.theme, password=password.get_secret_value())).encode())
        plan.seek(0)
        env = os.environ.copy()
        if configuration['disk'].get('root_gb'):
            env['TRIBO_ROOT_GB'] = str(int(configuration['disk']['root_gb']))
        installation = subprocess.Popen(['/bin/sh','/usr/local/sbin/saci-install-lab',
                                         mode, configuration['disk']['name'], configuration['disk']['identity']],stdin=plan,stdout=log,stderr=subprocess.STDOUT,env=env)
    return {'started':True}

reboot_requested = False

@app.post('/api/setup/reboot', status_code=202)
async def reboot(request: Request, authorization: str = Header(default='')):
    global reboot_requested
    authorize_action(request, authorization, 'reboot-installed-system')
    if installation is None or installation.poll() != 0 or Path('/etc/saci-desktop').exists():
        raise HTTPException(409, 'Restart requires a successfully completed installation')
    if not reboot_requested:
        result = subprocess.run(['/sbin/shutdown', '-r', 'now'], capture_output=True)
        if result.returncode:
            raise HTTPException(503, 'FreeBSD could not schedule the restart')
        reboot_requested = True
    return {'restarting': True}

class PowerAction(BaseModel):
    action: Literal['shutdown', 'restart']

@app.post('/api/saci/power', status_code=202)
def desktop_power(request: Request, value: PowerAction):
    # Installed desktop only; never allow an external site or a remote client
    # to schedule power actions through the privileged system API.
    if (not request.client or request.client.host != '127.0.0.1'
        or request.headers.get('host') != '127.0.0.1:8000'
        or request.headers.get('origin') != 'http://127.0.0.1:8000'
        or request.headers.get('sec-fetch-site') != 'same-origin'
        or request.headers.get('x-paje-power') != value.action):
        raise HTTPException(403)
    if platform.system() != 'FreeBSD' or not Path('/etc/saci-desktop').is_file():
        raise HTTPException(409, 'Disponível após a instalação.')
    flag = '-p' if value.action == 'shutdown' else '-r'
    result = subprocess.run(['/sbin/shutdown', flag, 'now'], capture_output=True)
    if result.returncode:
        raise HTTPException(503, 'Não foi possível executar a ação.')
    return {'accepted': True}

@app.get('/api/setup/install/status')
def install_status():
    global password
    receipt = Path('/var/log/saci-install.log')
    if installation is None and Path('/etc/saci-desktop').is_file() and receipt.is_file():
        return {'started': True, 'exit': 0, 'retryable': False, 'log': receipt.read_text(errors='replace')[-2000:]}
    exit_code = installation.poll() if installation else None
    log = Path('/tmp/saci-install.log').read_text(errors='replace')[-2000:] if installation else ''
    problem = None
    if exit_code == 12:
        match = re.search(r'^TRIBO_PREPARE_ERROR=(dns|github|connection|certificate|packages)$', log, re.M)
        if match:
            problem = match[1]
            log = log[:match.start()].rstrip()
    if installation and ((exit_code is not None and exit_code != 12) or 'Preparando partições GPT' in log):
        password = None
    return {'started': installation is not None, 'exit': exit_code,
            'retryable': exit_code == 12 and password is not None, 'problem': problem, 'log': log}

ui = Path(__file__).resolve().parent / 'ui'

@app.get('/api/saci/machine')
def saci_machine():
    import os
    import shutil
    system = os.uname()
    disk = shutil.disk_usage('/')
    return {'host': system.nodename, 'release': f'{system.sysname} {system.release}',
            'arch': system.machine, 'cpus': os.cpu_count(),
            'disk': {'free': disk.free, 'total': disk.total}}

from system_settings import router as settings_router
app.include_router(settings_router)
if Path('/etc/saci-desktop').is_file():
    try:
        import json
        import sys
        from importlib.util import module_from_spec, spec_from_file_location
        from tribo_config import APPS_DIR

        ident = 'tribo-os--8e6f7fc32da7419b9ee162a591b4b1b6'
        apps_root = APPS_DIR.resolve(strict=True)
        package = (apps_root / ident).resolve(strict=True)
        receipt = json.loads((package / '.origem-git.json').read_text())
        if (package.parent != apps_root or package.stat().st_uid != 0
                or receipt.get('id') != ident or receipt.get('publicador') != 'tribo-os'):
            raise ValueError('Origem inválida do pacote Configurações')
        panel = package / 'servidor/painel'
        spec = spec_from_file_location('painel', panel / '__init__.py',
                                      submodule_search_locations=[str(panel)])
        module = module_from_spec(spec)
        sys.modules['painel'] = module
        spec.loader.exec_module(module)
        from painel.api import router as panel_router
        app.include_router(panel_router)
        from painel.backup import start_scheduler, stop_scheduler
        app.router.add_event_handler('startup', start_scheduler)
        app.router.add_event_handler('shutdown', stop_scheduler)
    except Exception:
        import logging
        logging.exception("Painel de configurações indisponível")
from tribo_audio import router as audio_router
app.include_router(audio_router)
from volumes import router as volumes_router
app.include_router(volumes_router)
from partition_admin import router as partition_admin_router
app.include_router(partition_admin_router)
from paje_screen import router as screen_router
from ports_catalog import router as ports_router
from store import router as store_router
from webapps import router as webapps_router
from tribo_ai import router as ai_router
app.include_router(ai_router)
from tribo_voice import router as voice_router
app.include_router(voice_router)
app.include_router(webapps_router)
app.include_router(store_router)
app.include_router(ports_router)
app.include_router(screen_router)
from tribo_nvidia_control import router as nvidia_control_router
app.include_router(nvidia_control_router)
from tribo_av import router as av_router
app.include_router(av_router)
from tribo_loader import router as app_loader_router, autoload_core_routes
app.include_router(app_loader_router)
from tribo_runner import router as git_apps_router
app.include_router(git_apps_router)
autoload_core_routes(app)
import domain_modules
domain_modules.attach(app,'http://127.0.0.1:8001')
from boot_ready import router as boot_ready_router
app.include_router(boot_ready_router)

from tribo_cursor import local_cursor
local_cursor(app, authorized)

if Path('/etc/saci-desktop').is_file():
    from tribo_lan import administrator, router as discovery_router
    from tribo_web import NetworkBoundary, attach
    app.include_router(discovery_router)
    attach(app, administrator, ui)
    app.add_middleware(NetworkBoundary)
    app.mount('/libs', StaticFiles(directory='/usr/local/share/tribo/libs'), name='tribo-libs')


# These official applications use the authenticated desktop origin.
# Serve only the web assets of their verified Loja installation.
def installed_page(ident):
    from fastapi.responses import FileResponse
    import json
    def serve(asset: str = "index.html"):
        root = Path("/var/db/saci-webapps") / ident
        try:
            receipt = json.loads((root / ".origem-git.json").read_text())
            if receipt["id"] != ident or receipt["publicador"] != "tribo-os":
                raise ValueError()
            base = root.resolve(strict=True)
            file = (base / (asset or "index.html")).resolve(strict=True)
            if not file.is_relative_to(base) or file.suffix not in {".html",".js",".css",".svg",".png",".webp",".woff2",".json"} or not file.is_file():
                raise ValueError()
        except (ValueError, KeyError, OSError):
            raise HTTPException(404)
        headers = {"Cache-Control": "no-cache"} if file.suffix in {".html", ".js", ".css", ".json"} else None
        return FileResponse(file, headers=headers)
    return serve

for slug, ident in {'logs': 'tribo-os--95a37114e4a640cb86b18c6c4b0c9aac', 'configuracoes': 'tribo-os--8e6f7fc32da7419b9ee162a591b4b1b6', 'ide': 'tribo-os--a20bfd7463a04d7eae27f99e0e46a611', 'chat': 'tribo-os--f52ad22f99aa4c2f8925fe9708d228cc'}.items():
    app.add_api_route("/app/paje/"+slug+"/{asset:path}", installed_page(ident), methods=["GET"], include_in_schema=False)

app.mount('/login', StaticFiles(directory=ui/'app/paje/login', html=True), name='login')
from webapps import INSTALLED as WEBAPPS_INSTALLED

DESKTOP_PKG_ID = 'tribo-os--7a3c9e12b4f05d81a2c6e8f0914b3d22'
LOJA_PKG_ID = 'tribo-os--1d896a7847da4ce6a3f21f912ba36992'
SYSTEM_OVERRIDES = (
    ('loja/', LOJA_PKG_ID),
    ('app/paje/', DESKTOP_PKG_ID),
)

class DesktopFiles(StaticFiles):
    async def get_response(self, path, scope):
        installer_response = wizard_asset(path)
        if installer_response is not None:
            return installer_response
        if path in ('', '.') and Path('/etc/saci-desktop').is_file():
            from fastapi.responses import RedirectResponse
            return RedirectResponse('/desktop/')
        for prefix, pkg_id in SYSTEM_OVERRIDES:
            if path == prefix.rstrip('/') or path.startswith(prefix):
                rel = path[len(prefix):] if path.startswith(prefix) else ''
                rel = rel or 'index.html'
                if any(part.startswith('.') or part == 'servidor' for part in Path(rel).parts) or Path(rel).suffix in ('.py', '.pyc'):
                    raise HTTPException(404)
                pkg_root = WEBAPPS_INSTALLED / pkg_id
                try:
                    if pkg_root.is_dir():
                        import json
                        receipt = json.loads((pkg_root / '.origem-git.json').read_text())
                        if receipt.get('id') != pkg_id or receipt.get('publicador') != 'tribo-os':
                            break
                        base = pkg_root.resolve(strict=True)
                        candidate = (base / rel).resolve(strict=True)
                        if candidate.is_relative_to(base) and candidate.is_file():
                            from fastapi.responses import FileResponse
                            headers = {'Cache-Control': 'no-cache'} if candidate.suffix in {'.html', '.js', '.mjs', '.css', '.json'} else None
                            return FileResponse(candidate, headers=headers)
                except (OSError, ValueError):
                    pass
                break
        response = await super().get_response(path, scope)
        # Revalidar o shell mesmo quando o Firefox mantém o perfil entre boots.
        if path.endswith(('.js', '.mjs', '.css', '.html')) or response.headers.get('content-type', '').startswith('text/html'):
            response.headers.setdefault('Cache-Control', 'no-cache')
        return response

app.mount('/', DesktopFiles(directory=ui, html=True), name='ui')
