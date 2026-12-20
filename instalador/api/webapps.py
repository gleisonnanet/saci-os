"""Development source tree (read-only) and installed web apps (separate origin)."""
from pathlib import Path
from importlib.metadata import PackageNotFoundError, version
from packaging.requirements import InvalidRequirement, Requirement
from tempfile import NamedTemporaryFile, mkdtemp
import os
import re
import shutil
import threading
import asyncio
import secrets

from fastapi import FastAPI, APIRouter, HTTPException, Request
from starlette.staticfiles import StaticFiles
from starlette.responses import HTMLResponse, JSONResponse
from starlette.concurrency import run_in_threadpool
import hashlib
from store import check_local
import domain_modules
import git_catalog
import tribo_registry as registry
import json
from anyio import from_thread

from tribo_config import APPS_DIR
from tribo_loader import attach_dynamic_frontend

SHARE = Path('/mnt/saci-apps')
INSTALLED = APPS_DIR
UI = Path(__file__).resolve().parent/'ui'
VALID = re.compile(r'[a-z][a-z0-9-]{0,47}')
RESERVED = {'paje','loja','curupira'}
lock = threading.Lock()
router = APIRouter(prefix='/api/loja/apps')


def valid(ident):
    return VALID.fullmatch(ident) and ident not in RESERVED


def validate_python_dependencies(stage):
    if not (stage / 'paje.json').is_file():
        return
    requirements = stage / 'requirements.txt'
    if not requirements.is_file():
        raise ValueError('Falta o arquivo requirements.txt do módulo Python.')
    for line in requirements.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        try:
            requirement = Requirement(line)
        except InvalidRequirement as exc:
            raise ValueError(f'Requisito Python inválido: {line}') from exc
        if requirement.marker and not requirement.marker.evaluate():
            continue
        if requirement.url or requirement.extras:
            raise ValueError(f'Requisito Python sem suporte: {line}')
        try:
            installed = version(requirement.name)
        except PackageNotFoundError as exc:
            raise ValueError(f'{line}: biblioteca ausente no sistema.') from exc
        if installed not in requirement.specifier:
            raise ValueError(f'{line}: a versão disponível é {installed}.')


def record_dependency_error(path, entry, error):
    with NamedTemporaryFile(mode='w', dir=path.parent, delete=False) as out:
        json.dump({'versao': entry.get('versao'), 'commit': entry.get('commit'),
                   'motivo': str(error)}, out, ensure_ascii=False)
    os.replace(out.name, path)


def catalog():
    source = SHARE/'app'
    available = {p.name for p in source.iterdir() if valid(p.name) and not p.is_symlink()
                 and (p/'index.html').is_file()} if source.is_dir() else set()
    installed = {p.name for p in INSTALLED.iterdir() if valid(p.name) and (p/'index.html').is_file()} if INSTALLED.exists() else set()
    linked = {p.stem for p in INSTALLED.glob('*.link') if valid(p.stem)}
    remote = git_catalog.entries(INSTALLED)
    apps = []
    for key in sorted(available | installed | linked | remote.keys()):
        receipt = INSTALLED/key/'.origem-git.json'
        installed_git = json.loads(receipt.read_text()) if key in installed and receipt.is_file() else None
        entry = remote.get(key)
        error_path = INSTALLED / ('.erro-' + key + '.json')
        try:
            failed = json.loads(error_path.read_text())
        except (OSError, ValueError):
            failed = None
        runtime_error = None
        if key in installed and key not in linked:
            try:
                report = json.loads((INSTALLED / ('.execucao-' + key + '.json')).read_text())
                if report.get('revisao') == str((INSTALLED / key).resolve()):
                    runtime_error = {k: report.get(k) for k in ('versao','quando','motivo')}
            except (OSError, ValueError):
                pass
        apps.append({'erro_execucao':runtime_error,'erro_instalacao':failed,'id':key,'nome':(entry or installed_git or {}).get('nome',key.capitalize()),
                     'base':registry.protected(key, entry, installed_git),'protegido':registry.protected(key, entry, installed_git),'disponivel':key in available,'git':entry,'git_instalado':installed_git,'copia_instalada':key in installed,
                     'modo':'desenvolvimento' if key in linked else 'instalado' if key in installed else None})
    return {'compartilhado':source.is_dir(),'apps':apps}


@router.post('/sincronizar')
def sync_catalog(request: Request):
    check_local(request)
    with lock:
        git_catalog.refresh(INSTALLED)
        return catalog()


@router.get('')
def list_apps(request: Request):
    check_local(request)
    return catalog()


@router.get('/{ident}/modulo')
async def module_status(ident: str, request: Request):
    check_local(request)
    return await domain_modules.status(ident)


@router.get('/{ident}/tamanho')
def app_size(ident: str, request: Request):
    check_local(request)
    if not valid(ident):
        raise HTTPException(404)
    local = INSTALLED/ident
    shared = SHARE/'app'/ident
    root = local if local.is_dir() else shared
    if not root.is_dir() or (root == shared and root.is_symlink()):
        raise HTTPException(404)
    size = 0
    for directory, dirs, files in os.walk(root):
        for name in files:
            path = Path(directory)/name
            if not path.is_symlink():
                try:
                    size += path.stat().st_size
                except FileNotFoundError:
                    pass
    return {'bytes': size, 'local': root == local}


# Both listeners share the same event loop. Never persist launch requests.
_launch = {}

# A categoria da Loja é editorial. Só o pacote instalado declara o que abre.
FILE_TYPES = {
    'audio/mpeg': ('audio','mp3 mp2'), 'audio/flac': ('audio','flac'),
    'audio/wav': ('audio','wav'), 'audio/ogg': ('audio','ogg oga opus'),
    'audio/mp4': ('audio','m4a'), 'audio/aac': ('audio','aac'),
    'video/mp4': ('video','mp4 m4v'), 'video/webm': ('video','webm'),
    'video/ogg': ('video','ogv'), 'video/x-matroska': ('video','mkv'),
    'video/quicktime': ('video','mov'), 'video/x-msvideo': ('video','avi'),
    'image/jpeg': ('image','jpg jpeg'), 'image/png': ('image','png'),
    'image/webp': ('image','webp'), 'image/gif': ('image','gif'),
    'image/svg+xml': ('image','svg'), 'image/avif': ('image','avif'),
    'application/pdf': ('document','pdf'), 'text/plain': ('document','txt'),
    'application/epub+zip': ('document','epub'),
    'text/markdown': ('document','md markdown'), 'text/csv': ('document','csv'),
    'application/vnd.oasis.opendocument.text': ('document','odt'),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ('document','docx'),
    'model/gltf+json': ('model','gltf'), 'model/gltf-binary': ('model','glb'),
    'model/obj': ('model','obj'), 'application/x-blender': ('model','blend'),
}
DEFAULT_ICONS={'epub':'ebook','pdf':'pdf','txt':'text','csv':'csv','svg':'vector','gltf':'3d-model',
               'glb':'3d-model','obj':'3d-model','blend':'3d-model'}


MIME_NAME = re.compile(r'[a-z0-9][a-z0-9!#$&^_.+-]{0,63}/[a-z0-9][a-z0-9!#$&^_.+-]{0,63}')
EXTENSION = re.compile(r'[a-z0-9][a-z0-9_+-]{0,23}')
MIME_GROUPS = {'audio':'audio', 'video':'video', 'image':'image', 'model':'model'}


def effective_file_types(preferences):
    definitions = {mime: (group, extensions.split()) for mime, (group, extensions) in FILE_TYPES.items()}
    used = {extension for _, extensions in definitions.values() for extension in extensions}
    custom = preferences.get('customTypes')
    if not isinstance(custom, dict):
        return definitions
    for mime, extensions in custom.items():
        if (mime not in definitions and MIME_NAME.fullmatch(mime)
                and isinstance(extensions, list) and 0 < len(extensions) <= 12
                and all(isinstance(ext, str) and EXTENSION.fullmatch(ext) and ext not in used for ext in extensions)):
            group = MIME_GROUPS.get(mime.split('/', 1)[0], 'document')
            definitions[mime] = (group, list(dict.fromkeys(extensions)))
            used.update(extensions)
    return definitions


def supports_mime(manifest, mime):
    offered = manifest.get('mimeTypes')
    return isinstance(offered, list) and (mime in offered or mime.split('/', 1)[0]+'/*' in offered)


def change_file_type(model, state, key, action, extensions):
    mime = key.strip().lower()
    prefs = state.setdefault('associations', {})
    custom = prefs.setdefault('customTypes', {})
    if action == 'remove':
        if mime in FILE_TYPES:
            raise HTTPException(409, 'Este tipo MIME faz parte do sistema.')
        if mime not in custom:
            raise HTTPException(404, 'Tipo MIME personalizado não encontrado.')
        del custom[mime]
        for group in ('defaults', 'icons'):
            prefs.get(group, {}).pop(mime, None)
        return
    if action != 'add' or not MIME_NAME.fullmatch(mime):
        raise HTTPException(422, 'Informe um tipo MIME no formato tipo/subtipo.')
    if mime in model['types'] or mime in custom:
        raise HTTPException(409, 'Este tipo MIME já existe.')
    if not isinstance(extensions, list) or not 0 < len(extensions) <= 12 or not all(isinstance(item,str) for item in extensions):
        raise HTTPException(422, 'Informe de uma a doze extensões de arquivo.')
    extensions = list(dict.fromkeys(item.strip().lower().lstrip('.') for item in extensions))
    if not all(EXTENSION.fullmatch(ext) for ext in extensions):
        raise HTTPException(422, 'Extensão inválida.')
    reserved = {ext for item in model['types'].values() for ext in item['extensions']}
    duplicate = sorted(set(extensions) & reserved)
    if duplicate:
        raise HTTPException(409, 'Extensão já cadastrada: ' + ', '.join('.'+ext for ext in duplicate))
    if len(custom) >= 256:
        raise HTTPException(409, 'Limite de tipos MIME personalizados atingido.')
    custom[mime] = extensions


def file_handlers():
    from tribo_controls import config,lock as profile_lock
    icons=sorted(p.stem for p in (UI/'app/paje/icons/system/mimetypes').glob('mime-*.svg')
                 if re.fullmatch('mime-[a-z0-9-]+',p.stem))
    with profile_lock:
        preferences=config().get('associations',{})
    definitions=effective_file_types(preferences)
    apps=[]
    if os.access('/usr/local/bin/firefox',os.X_OK) or os.access('/usr/local/lib/firefox/firefox',os.X_OK):
        apps.append(dict(id='externo-firefox',name='Firefox',types=['browser']))
    for directory in sorted(INSTALLED.iterdir()) if INSTALLED.exists() else []:
        if not valid(directory.name) or not (directory/'index.html').is_file() or (INSTALLED/(directory.name+'.link')).exists():
            continue
        try:
            receipt=registry.validate(json.loads((directory/'.origem-git.json').read_text()))
            manifest=json.loads((directory/'tribo.json').read_text())
            if receipt['publicador']!='tribo-os' or registry.mount_name(receipt)!=directory.name or manifest['id']!=receipt['id']:
                continue
            accepted=[mime for mime in definitions if supports_mime(manifest, mime)]
            if accepted:
                apps.append(dict(id=directory.name,name=manifest['nome'],types=accepted))
        except (OSError,ValueError,KeyError,TypeError):
            continue
    types={}
    for mime,(group,extensions) in definitions.items():
        icon='mime-'+DEFAULT_ICONS.get(extensions[0],group)
        types[mime]=dict(group=group,extensions=extensions,icon=icon,custom=mime not in FILE_TYPES)
    choices={key:[a['id'] for a in apps if key in a['types']] for key in ['browser',*types]}
    preferred_reader = registry.POLICY['owners'].get('reading.epub')
    epub_choices = choices['application/epub+zip']
    if preferred_reader in epub_choices:
        epub_choices.insert(0, epub_choices.pop(epub_choices.index(preferred_reader)))
    for group in {v['group'] for v in types.values()}:
        choices[group]=[a['id'] for a in apps if any(a['id'] in choices[k] for k,v in types.items() if v['group']==group)]
    defaults={k:v for k,v in preferences.get('defaults',{}).items() if v in choices.get(k,[])}
    overrides={k:v for k,v in preferences.get('icons',{}).items() if k in types and v in icons}
    for mime,item in types.items():
        options=choices[mime]
        handler=defaults.get(mime)
        if handler is None:
            handler=preferred_reader if mime=='application/epub+zip' and preferred_reader in options else defaults.get(item['group'])
        item['handler']=handler if handler in options else next(iter(options),None)
        item['icon']=overrides.get(mime,item['icon'])
    return dict(apps=apps,types=types,icons=icons,choices=choices,defaults=defaults,overrides=overrides)


@router.get('/associacoes')
def associations(request:Request):
    check_local(request)
    return file_handlers()


@router.get('/compatibilidade')
def compatible_apps(request: Request, nome: str = ''):
    if not getattr(request.state,'tribo_compatibility',False):
        check_local(request)
    if not nome or len(nome)>255 or '/' in nome or '\\' in nome:
        raise HTTPException(400, 'Informe o nome de um arquivo.')
    extension=Path(nome).suffix.lower().removeprefix('.')
    mime=next((kind for kind, item in file_handlers()['types'].items() if extension in item['extensions']),None)
    apps=[]
    if mime:
        for ident,item in git_catalog.entries(INSTALLED).items():
            if valid(ident) and supports_mime(item,mime):
                apps.append({'id':ident,'nome':item.get('nome') or ident})
    return {'mime':mime,'apps':sorted(apps,key=lambda app:app['nome'].casefold())}


@router.post('/associacoes')
def associate(request:Request, change:dict):
    from tribo_controls import config,save,lock as profile_lock
    from paje_screen import local
    local(request)
    with profile_lock:
        model=file_handlers()
        kind,key,value=(change.get(k) for k in ('kind','key','value'))
        if not all(isinstance(v,str) for v in (kind,key,value)):
            raise HTTPException(422,'invalid_association')
        if kind=='type':
            state=config()
            change_file_type(model,state,key,value,change.get('extensions'))
            save(state)
            return file_handlers()
        if kind=='icons' and key in model['types']:
            options=model['icons']
        elif kind=='defaults' and key in model['choices']:
            options=model['choices'][key]
        else:
            raise HTTPException(422,'invalid_type')
        if value and value not in options:
            raise HTTPException(409,'handler_unavailable')
        state=config()
        prefs=state.setdefault('associations',{}).setdefault(kind,{})
        if value:
            prefs[key]=value
        else:
            prefs.pop(key,None)
        save(state)
    return file_handlers()


def kiosk_session(request):
    from desktop_auth import authorized, account_file
    from tribo_cursor import generation
    check_local(request)
    if request.url.scheme != 'http' or not authorized(request):
        raise HTTPException(403)
    stamp = generation(account_file.read_text().strip())
    if not stamp:
        raise HTTPException(409, 'Sessão bloqueada.')
    return stamp

@router.post('/totem/receber')
async def receive_launch(request: Request):
    stamp = kiosk_session(request)
    for ticket, job in _launch.items():
        if job['stamp'] == stamp and not job['taken'] and not job['result'].done():
            job['taken'] = True
            return {'ticket':ticket,'id':job['id']}
    return {}

@router.post('/totem/confirmar/{ticket}')
async def confirm_launch(ticket: str, request: Request, opened: bool):
    stamp = kiosk_session(request)
    job = _launch.get(ticket)
    if not job or not job['taken'] or job['stamp'] != stamp or job['result'].done():
        raise HTTPException(409)
    job['result'].set_result(opened)
    return {'ok':True}

@router.post('/{ident}/abrir')
async def launch_on_device(ident: str, request: Request):
    from tribo_cursor import generation
    check_local(request)
    name = getattr(request.state,'tribo_admin','')
    if request.url.scheme != 'https' or not name:
        raise HTTPException(403)
    stamp = generation(name)
    if not stamp or stamp != getattr(request.state,'tribo_generation',None):
        raise HTTPException(409,'Entre novamente com a conta da sessão desbloqueada do computador.')
    if ident.startswith('externo-'):
        from store import graphical_apps
        if not any(item['id'] == ident[len('externo-'):] and item['instalado'] for item in graphical_apps(request)):
            raise HTTPException(409, 'Aplicativo gráfico indisponível neste computador.')
    elif ident != 'loja':
        if not valid(ident):
            raise HTTPException(404)
        app = next((a for a in catalog()['apps'] if a['id']==ident),None)
        if not app or app['modo']!='instalado' or not app['git_instalado']:
            raise HTTPException(409,'Aplicativo indisponível neste computador.')
    if _launch:
        raise HTTPException(409,'Já existe uma abertura em andamento.')
    ticket = secrets.token_hex(16)
    result = asyncio.get_running_loop().create_future()
    _launch[ticket] = dict(id=ident, stamp=stamp, taken=False, result=result)
    try:
        if not await asyncio.wait_for(result,timeout=8) or generation(name)!=stamp:
            raise HTTPException(409,'O desktop não abriu a janela.')
        return {'opened':True,'id':ident}
    except asyncio.TimeoutError:
        raise HTTPException(504,'O desktop não confirmou a abertura.')
    finally:
        _launch.pop(ticket,None)


@router.post('/{ident}/{action}')
def manage(ident: str, action: str, request: Request):
    check_local(request)
    if not valid(ident) or action not in ('git','vincular','usar-copia','remover'):
        raise HTTPException(404)
    with lock:
        INSTALLED.mkdir(mode=0o755, parents=True, exist_ok=True)
        error_path = INSTALLED / ('.erro-' + ident + '.json')
        dest = INSTALLED/ident
        marker = INSTALLED/(ident+'.link')
        old = dest.resolve() if dest.is_symlink() else None
        src = SHARE/'app'/ident
        if action in ('instalar','vincular') and (src.is_symlink() or not (src/'index.html').is_file()):
            raise HTTPException(409, 'Aplicativo indisponível na pasta compartilhada.')
        if action in ('instalar','vincular','usar-copia') and getattr(request.state,'tribo_admin',''):
            raise HTTPException(403,'Desenvolvimento apenas no console local.')
        entry = git_catalog.entries(INSTALLED).get(ident)
        receipt = dest/'.origem-git.json'
        try:
            installed_entry = json.loads(receipt.read_text()) if receipt.is_file() else None
        except (OSError, ValueError):
            installed_entry = None
        if action in ('remover','vincular') and registry.protected(ident, entry, installed_entry):
            raise HTTPException(409,'Este aplicativo é protegido pelo Tribo OS.')
        if action == 'git':
            stage = Path(mkdtemp(prefix='.versao-', dir=INSTALLED))
            temp_link = INSTALLED/(ident+'.novo')
            try:
                if not entry:
                    raise HTTPException(404,'Aplicativo ausente no índice Git.')
                if 'publicador' in entry:
                    registry.check_dependencies(INSTALLED,entry)
                git_catalog.unpack(ident,entry,stage)
                if any(p.is_symlink() for p in stage.rglob('*')):
                    raise HTTPException(422,'O aplicativo contém links simbólicos.')
                try:
                    validate_python_dependencies(stage)
                except ValueError as error:
                    record_dependency_error(error_path, entry, error)
                    raise HTTPException(422, str(error)) from error
                # Files copied from the host are served by the unprivileged local web server.
                stage.chmod(0o755)
                for p in stage.rglob('*'): p.chmod(0o755 if p.is_dir() else 0o644)
                temp_link.unlink(missing_ok=True)
                temp_link.symlink_to(stage.name)
                if dest.is_dir() and not dest.is_symlink():
                    previous=INSTALLED/('.anterior-'+ident)
                    if previous.exists():
                        raise HTTPException(409,'Cópia anterior já existente.')
                    os.rename(dest,previous)
                    try:
                        os.replace(temp_link,dest)
                    except BaseException:
                        os.rename(previous,dest)
                        raise
                else:
                    os.replace(temp_link,dest)
            except BaseException:
                shutil.rmtree(stage,ignore_errors=True)
                raise
            marker.unlink(missing_ok=True)
        elif action == 'vincular':
            marker.touch()
        elif action == 'usar-copia':
            if not (dest/'index.html').is_file():
                raise HTTPException(409, 'Não há cópia instalada.')
            marker.unlink(missing_ok=True)
        else:
            marker.unlink(missing_ok=True)
            dest.unlink(missing_ok=True)
        if action in ('git','remover'):
            error_path.unlink(missing_ok=True)
        if action in ('instalar','git','remover') and old is not None and old.parent == INSTALLED and old.name.startswith('.versao-'):
            shutil.rmtree(old)
    from_thread.run(domain_modules.invalidate, ident)
    return catalog()


def frontend_revision(root):
    digest = hashlib.sha256()
    for directory, dirs, files in os.walk(root):
        dirs[:] = sorted(d for d in dirs if not d.startswith('.') and d not in ('node_modules','__pycache__'))
        for name in sorted(files):
            path = Path(directory)/name
            if path.suffix.lower() not in ('.js','.mjs','.html','.css','.json','.svg','.py') or path.is_symlink():
                continue
            try:
                content = path.read_bytes()
            except FileNotFoundError:
                continue
            digest.update(os.fsencode(path.relative_to(root)) + b'\0' + hashlib.sha256(content).digest())
    return digest.hexdigest()


LIVE_SCRIPT = """<script type="module">
const endpoint = location.pathname.split('/').slice(0,4).join('/') + '/.revisao';
const revision = '__PAJE_REVISION__';
async function poll(){
  try {
    const response = await fetch(endpoint, {cache:'no-store'});
    if(response.ok){
      const current = await response.json();
      if(revision && current !== revision) {location.reload();return;}

    }
  } catch { /* Share temporarily unavailable. */ } finally {setTimeout(poll,2000);}
}
poll().catch(()=>{});
</script>"""


class WebFiles(StaticFiles):
    async def get_response(self, path, scope):
        parts = Path(path).parts
        is_live = scope.get('path','').startswith('/live/app/') or scope.get('root_path','').endswith('/live/app')
        if is_live and len(parts)==2 and parts[1]=='.revisao' and valid(parts[0]):
            root = Path(self.directory)/parts[0]
            if root.is_symlink() or not root.is_dir():
                raise HTTPException(404)
            revision = await run_in_threadpool(frontend_revision, root)
            return JSONResponse(revision, headers={'Cache-Control':'no-store'})
        if len(parts)>1 and ('servidor' in parts or any(part.startswith('.') for part in parts)
                             or path.endswith(('.py','.pyc','requirements.txt'))):
            raise HTTPException(404)
        if is_live:
            scope = dict(scope, headers=[(key,value) for key,value in scope['headers']
                                         if key not in (b'if-none-match', b'if-modified-since')])
        response = await super().get_response(path,scope)
        if response.status_code==200 and hasattr(response,'path') and Path(response.path).suffix.lower()=='.html':
            # These pages always open in a Pajé window. Use its title bar.
            html = Path(response.path).read_text(encoding='utf-8')
            assets = '<script src="/paje-ui/js/core/TriboTheme.js"></script><script src="/paje-ui/js/core/WorkspacePicker.js"></script><link rel="stylesheet" href="/shell/embedded.css">'
            # HTML also allows an implicit head (for example Chat Tribo).
            anchor = re.search(r'</head\s*>|<body\b|<header\b|<main\b|<script\b', html, re.I)
            at = anchor.start() if anchor else len(html)
            html = html[:at] + assets + html[at:]
            html = re.sub(r'<html(?=[\s>])','<html data-paje-embedded="true"',html,count=1,flags=re.I)
            if is_live:
                revision = await run_in_threadpool(frontend_revision, Path(self.directory)/parts[0])
                html += LIVE_SCRIPT.replace('__PAJE_REVISION__', revision)
            response = HTMLResponse(html)
        response.headers['Cache-Control']='no-store'
        return response


static = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
# Optional mount: absence of the share must never prevent booting the desktop.
for url, directory in [('/app', INSTALLED),('/live/app', SHARE/'app'),
                       ('/shell',UI/'app/paje/css')]:
    static.mount(url, WebFiles(directory=str(directory),check_dir=False))
attach_dynamic_frontend(static)
for name in ['paje-ui','paje-branding']:
    static.mount('/live/'+name,StaticFiles(directory=str(UI/name),check_dir=False))
    static.mount('/'+name,StaticFiles(directory=str(UI/name),check_dir=False))

MONACO = UI/'paje-ui/vendor/vs'
static.mount('/vendor/vs',StaticFiles(directory=str(MONACO),check_dir=False))

@static.api_route('/api/caderno/{tail:path}', methods=['GET','HEAD','PUT','POST','PATCH','DELETE'])
async def relay_notebook(request: Request, tail: str):
    # Same-origin static host. The authenticated API remains the only authority.
    import httpx
    from urllib.parse import quote
    from starlette.responses import StreamingResponse
    from starlette.background import BackgroundTask
    origin='http://127.0.0.1:8001'
    if not request.client or request.client.host!='127.0.0.1' or request.url.netloc!='127.0.0.1:8001':
        raise HTTPException(403)
    if request.headers.get('origin',origin)!=origin or (request.method not in ('GET','HEAD') and request.headers.get('origin')!=origin):
        raise HTTPException(403)
    if any(x in ('.','..') for x in tail.split('/')) or '\\' in tail or tail.startswith('/'):
        raise HTTPException(400)
    headers={k:v for k,v in request.headers.items() if k in ('accept','content-type','cookie','if-none-match','if-modified-since','if-match','range','sec-fetch-site','sec-fetch-dest','x-sync-mode','x-last-modified','x-content-length','x-requested-with','x-permission','x-index')}
    headers.update({'origin':'http://127.0.0.1:8000','accept-encoding':'identity'})
    url='http://127.0.0.1:8000/api/caderno/'+quote(tail,safe='/@:-')
    if request.url.query:url+='?'+request.url.query
    conn=httpx.AsyncClient(timeout=70,trust_env=False)
    try:
        req=conn.build_request(request.method,url,headers=headers,content=None if request.method in ('GET','HEAD') else request.stream())
        res=await conn.send(req,stream=True)
    except Exception:
        await conn.aclose()
        raise
    out={k:v for k,v in res.headers.items() if k not in ('transfer-encoding','connection','set-cookie','content-length','content-encoding')}
    out['content-security-policy']="object-src 'none'; frame-ancestors 'self' http://127.0.0.1:8000"
    return StreamingResponse(res.aiter_bytes(),status_code=res.status_code,headers=out,background=BackgroundTask(conn.aclose))
