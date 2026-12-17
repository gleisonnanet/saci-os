"""Installed desktop controls. No client-provided shell commands or file paths."""
import datetime
import ipaddress
import json
import os
import pwd
import re
import subprocess
import sys
import tempfile
import threading
from pathlib import Path
from zoneinfo import ZoneInfo
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, ConfigDict

router = APIRouter(prefix='/controls')
lock = threading.RLock()
HERE = Path(__file__).parent
profiles = Path('/var/db/tribo-controls')
dns_file = Path('/etc/resolvconf.conf')
zone_file = Path('/var/db/zoneinfo')


def user():
    name = Path('/etc/saci-session-user').read_text().strip()
    account = pwd.getpwnam(name)
    if account.pw_uid < 1000 or account.pw_shell.endswith('nologin'):
        raise HTTPException(403)
    return account


def authorize(request):
    from paje_screen import local
    local(request)
    from grp import getgrnam
    account = user()
    if getgrnam('wheel').gr_gid not in os.getgrouplist(account.pw_name, account.pw_gid):
        raise HTTPException(403, 'admin_required')


def run(*args, graphical=False):
    opts = {}
    if graphical:
        account = user()
        opts = dict(user=account.pw_uid,group=account.pw_gid,extra_groups=[],
                    env=dict(DISPLAY=':0', XAUTHORITY=Path('/var/run/tribo-display-auth').read_text().strip(),
                             HOME=account.pw_dir,LC_ALL='C',PATH='/usr/local/bin:/usr/bin:/bin'))
    try:
        return subprocess.check_output(args, text=True, timeout=6, stderr=subprocess.PIPE, **opts).strip()
    except (OSError, subprocess.SubprocessError) as exc:
        raise HTTPException(503, Path(args[0]).name + '_failed') from exc


def atomic(path, text):
    with tempfile.NamedTemporaryFile(mode='w', dir=path.parent, delete=False) as f:
        f.write(text)
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name, path)
    directory = os.open(path.parent, os.O_RDONLY)
    try:
        os.fsync(directory)
    finally:
        os.close(directory)


def profile():
    return profiles / (str(user().pw_uid)+'.json')


def config():
    path = profile()
    return json.loads(path.read_text()) if path.exists() else {}


def save(data):
    profiles.mkdir(mode=0o700, exist_ok=True)
    atomic(profile(), json.dumps(data))


class Strict(BaseModel):
    model_config = ConfigDict(extra='forbid',strict=True)


class Mouse(Strict):
    name: str = Field(max_length=256)
    speed: float | None = Field(None,ge=-1,le=1,allow_inf_nan=False)
    natural: bool | None = None
    left: bool | None = None
    tap: bool | None = None


def pointers(values=None):
    return json.loads(run(sys.executable, '-I', str(HERE/'tribo_pointer.py'),json.dumps(values or {}),graphical=True))


@router.get('/mouse')
def mouse():
    return pointers()


@router.post('/mouse')
def set_mouse(value: Mouse, request: Request):
    authorize(request)
    with lock:
        current = next((p for p in pointers() if p['name']==value.name),None)
        changes = value.model_dump(exclude_none=True,exclude={'name'})
        if not current or not changes or not changes.keys() <= current.keys():
            raise HTTPException(422, 'unsupported_pointer')
        result = pointers({value.name:changes})
        data = config()
        data.setdefault('mouse',{}).setdefault(value.name,{}).update(changes)
        save(data)
        return result


class Keyboard(Strict):
    layout: str
    delay: int = Field(ge=200,le=2000)
    rate: int = Field(ge=1,le=60)
    repeat: bool


def layouts():
    section=Path('/usr/local/share/X11/xkb/rules/evdev.lst').read_text().split('! layout',1)[1].split('!',1)[0]
    return dict(re.findall(r'^\s*([\w-]+)\s+(.+)$',section,re.M))


@router.get('/keyboard')
def keyboard():
    kb=run('/usr/local/bin/setxkbmap','-query',graphical=True)
    state=run('/usr/local/bin/xset','q',graphical=True)
    delay,rate=re.search(r'auto repeat delay:\s+(\d+)\s+repeat rate:\s+(\d+)',state).groups()
    return dict(layout=re.search(r'layout:\s+(\S+)',kb)[1],layouts=layouts(),delay=int(delay),
                rate=int(rate),repeat=bool(re.search(r'auto repeat:\s+on',state)))


def apply_keyboard(k):
    if k.layout not in layouts():
        raise HTTPException(422,'unsupported_layout')
    run('/usr/local/bin/setxkbmap','-layout',k.layout,graphical=True)
    run('/usr/local/bin/xset','r','rate',str(k.delay),str(k.rate),graphical=True)
    run('/usr/local/bin/xset','r' if k.repeat else '-r',graphical=True)


@router.post('/keyboard')
def set_keyboard(value: Keyboard, request: Request):
    authorize(request)
    with lock:
        apply_keyboard(value)
        save(config() | {'keyboard':value.model_dump()})
        return keyboard()


def restore():
    data=config()
    if 'keyboard' in data:
        apply_keyboard(Keyboard(**data['keyboard']))
    if 'mouse' in data:
        pointers(data['mouse'])


class Network(Strict):
    dns: list[str] = Field(max_length=3)


def read_dns():
    return dns_file.read_text() if dns_file.exists() else ''


@router.get('/network')
def network():
    interfaces=[]
    for block in re.split(r'\n(?=\S)',run('/sbin/ifconfig','-a')):
        if not block or 'LOOPBACK' in block.splitlines()[0]:
            continue
        name=block.split(':')[0]
        if not re.fullmatch(r'[\w.-]+',name):
            continue
        fields=dict(re.findall(r'^\s*(status|media): (.+)$',block,re.M))
        interfaces.append(dict(name=name,addresses=re.findall(r'\binet6?\s+(\S+)',block),**fields))
    try:
        route=run('/sbin/route','-n','get','default')
    except HTTPException:
        route=''
    gateway=re.search(r'gateway:\s+(\S+)',route)
    dns=Path('/etc/resolv.conf')
    override=re.search(r'^name_servers="([0-9a-fA-F.: ]+)" # Tribo DNS$',read_dns(),re.M)
    return dict(interfaces=interfaces,gateway=gateway[1] if gateway else None,
                active=re.findall(r'^nameserver\s+(\S+)',dns.read_text(),re.M) if dns.exists() else [],
                dns=override[1].split() if override else [])


@router.post('/network')
def set_network(value: Network, request: Request):
    authorize(request)
    try:
        servers = [str(ipaddress.ip_address(ip)) for ip in value.dns if '%' not in ip]
        if len(servers)!=len(value.dns):
            raise ValueError()
    except ValueError:
        raise HTTPException(422,'invalid_dns')
    with lock:
        before=read_dns()
        text=re.sub(r'^name_servers="[^"]*" # Tribo DNS\n?', '',before,flags=re.M)
        if servers:
            if re.search(r'^\s*name_servers=',text,re.M):
                raise HTTPException(409,'external_dns_config')
            text=text.rstrip()+'\nname_servers="'+' '.join(servers)+'" # Tribo DNS\n'
        if text!=before:
            atomic(dns_file,text)
            try:
                run('/sbin/resolvconf','-u')
            except HTTPException:
                atomic(dns_file,before)
                run('/sbin/resolvconf','-u')
                raise
        return network()


def zones():
    return sorted({'UTC'}|{line.split()[2] for line in Path('/usr/share/zoneinfo/zone.tab').read_text().splitlines()
                            if line and not line.startswith('#')})


class Clock(Strict):
    zone: str
    ntp: bool


@router.get('/datetime')
def clock():
    zone=zone_file.read_text().strip() if zone_file.exists() else 'UTC'
    return dict(zone=zone,zones=zones(),now=datetime.datetime.now(ZoneInfo(zone)).isoformat(timespec='seconds'),
                ntp=run('/usr/sbin/sysrc','-n','ntpd_enable')=='YES',
                running=subprocess.run(['/usr/sbin/service','ntpd','onestatus'],capture_output=True,timeout=5).returncode==0)


@router.post('/datetime')
def set_clock(value: Clock, request: Request):
    authorize(request)
    with lock:
        if value.zone not in zones():
            raise HTTPException(422,'invalid_zone')
        before=clock()
        if value.zone!=before['zone']:
            run('/usr/sbin/tzsetup','-s',value.zone)
        if value.ntp!=before['ntp'] or value.ntp!=before['running']:
            try:
                if value.ntp!=before['running']:
                    run('/usr/sbin/service','ntpd','onestart' if value.ntp else 'onestop')
                run('/usr/sbin/sysrc','ntpd_enable='+('YES' if value.ntp else 'NO'))
            except HTTPException:
                if before['zone']!=value.zone:
                    run('/usr/sbin/tzsetup','-s',before['zone'])
                raise
        return clock()


if __name__=='__main__':
    restore()


def boot_time():
    if not sys.platform.startswith('freebsd'):
        return None
    value=subprocess.check_output(['/sbin/sysctl','-n','kern.boottime'],text=True,timeout=3)
    match=re.search(r'sec = (\d+)',value)
    return int(match[1]) if match else None


BOOT_TIME=boot_time()


def safe_lines(path, source=''):
    import stat
    try:
        fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    except OSError:
        return []
    with os.fdopen(fd,'rb') as stream:
        info=os.fstat(fd)
        if not stat.S_ISREG(info.st_mode):
            return []
        stream.seek(max(0,info.st_size-131072))
        text=stream.read(131072).decode(errors='replace')
    if source == 'Kernel':
        text = text.rsplit('---<<BOOT>>---',1)[-1]
    result=[]
    for line in text.splitlines():
        if len(line)>4096:
            continue
        if source=='Xorg' and '(WW) warning, (EE) error' in line:
            continue
        if source=='FreeBSD' and BOOT_TIME:
            try:
                now=datetime.datetime.now()
                month='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split().index(line[:3])+1
                stamp=datetime.datetime(now.year,month,int(line[4:6]),int(line[7:9]),int(line[10:12]),int(line[13:15]))
                if stamp>now+datetime.timedelta(days=1):
                    stamp=stamp.replace(year=now.year-1)
                if stamp.timestamp()<BOOT_TIME:
                    continue
            except ValueError:
                continue
        if source == 'Módulos' and not line.startswith('[TriboApp]'):
            continue
        if source == 'API' and line.startswith('[TriboApp]'):
            continue
        match=re.search(r'"(GET|PUT|POST|DELETE|PATCH) (/api/[a-z0-9/_-]+)[^ ]* HTTP/[^"]+" (\d{3})',line)
        if match:
            method,path,status=match.groups()
            if int(status)>=400 or method!='GET' or path not in ('/api/system','/api/system/processes','/api/loja/apps'):
                if path!='/api/settings/controls/logs' and 'receber' not in path:
                    result.append(clean_console(f'{status} {method} {path[:100]}'))
            continue
        if re.search(r'password|senha|token|authorization|cookie|secret|https?://|\?(\w+)=|bearer|session|/home/',line,re.I):
            continue
        if source in ('Firefox','Módulos') or (source=='API' and re.search(r'^(INFO|DEBUG|WARNING|ERROR|CRITICAL)[: ]',line) and 'HTTP/' not in line):
            result.append(clean_console(line))
            continue
        if re.search(r'already loaded|cannot register|can.t re-use a leaf|\(EE\)|\(WW\)|\berror\b|warning|failed|exception|\w+Error:|scfb\(0\).*Using: depth|\bdrmn?\d*\b.*(HDMI|EDID)',line,re.I):
            result.append(clean_console(line))
    return result[-160:]


@router.get('/logs')
def logs(request: Request):
    account=user()
    if request.url.scheme == 'https' and getattr(request.state,'tribo_admin','') != account.pw_name:
        raise HTTPException(403)
    from grp import getgrnam
    if getgrnam('wheel').gr_gid not in os.getgrouplist(account.pw_name,account.pw_gid):
        raise HTTPException(403)
    data = {name:safe_lines(path,name) for name,path in {
        'Módulos':'/tmp/saci-installer.log',
        'API':'/tmp/saci-installer.log','Firefox':'/tmp/saci-firefox.log',
        'Xorg':'/tmp/saci-xorg.log','FreeBSD':'/var/log/messages'}.items()}
    data['Histórico'] = safe_lines('/var/log/messages','Histórico')
    data['Kernel'] = safe_lines('/var/run/dmesg.boot','Kernel')
    data['Tribo'] = read_console(account.pw_uid)
    return data


class ConsoleEntry(BaseModel):
    level: str = Field(pattern='^(log|info|warn|error|debug)$')
    message: str = Field(max_length=400)


class ConsoleBatch(BaseModel):
    entries: list[ConsoleEntry] = Field(min_length=1,max_length=20)


def clean_console(message):
    line = ' '.join(message.split())
    line = re.sub(r'tribo-os--([a-f0-9]{8})[a-f0-9]{24}',r'app-\1',line)
    line = re.sub(r'(?i)(?:[a-z0-9._+-]+@[a-z0-9.-]+|[a-z0-9_-]*key=[^ ]+)', '[privado]',line)
    line = re.sub(r'(password|passwd|senha|authorization|token|cookie|secret|bearer|api[_-]?key|session|grant|prompt|transcript).*','[privado]',line,flags=re.I)
    return re.sub(r'[?#]\S*|/home/\S*|https?://\S+|[\w+=-]{28,}', '…',line,flags=re.I)[:360]


def read_console(uid):
    with lock:
        path = profiles / f'console-{uid}.log'
        if not path.exists():
            return []
        with path.open('rb') as stream:
            stream.seek(max(0,os.fstat(stream.fileno()).st_size-65536))
            return stream.read().decode(errors='replace').splitlines()[-100:]


@router.post('/logs')
def save_console(request: Request, batch: ConsoleBatch):
    authorize(request)
    uid = user().pw_uid
    origin = 'Web' if request.url.scheme == 'https' else 'PC'
    now = datetime.datetime.now().astimezone().isoformat(timespec='seconds')
    with lock:
        profiles.mkdir(mode=0o700,exist_ok=True)
        path = profiles / f'console-{uid}.log'
        if path.exists() and path.stat().st_size >= 512*1024:
            path.replace(path.with_suffix('.old'))
        with open(path,'a',encoding='utf8',opener=lambda p,f:os.open(p,f|os.O_NOFOLLOW,0o600)) as stream:
            for entry in batch.entries:
                stream.write(f'{now} {origin} {entry.level} {clean_console(entry.message)}\n')
    return {'saved':len(batch.entries)}


def font_profile(update=None):
    import tribo_fonts
    account=user()
    if update is not None:
        try:
            tribo_fonts.check(update)
        except (ValueError,TypeError):
            raise HTTPException(422,'invalid_fonts')
    try:
        result=subprocess.run([sys.executable,'-I',str(HERE/'tribo_fonts.py'),'save' if update is not None else 'read'],
            input=json.dumps(update),text=True,timeout=18,capture_output=True,check=True,
            cwd='/',user=account.pw_uid,group=account.pw_gid,extra_groups=[],
            env=dict(HOME=account.pw_dir,PATH='/usr/local/bin:/usr/bin:/bin',LC_ALL='C.UTF-8',
                     FONTCONFIG_FILE='/usr/local/etc/fonts/fonts.conf'))
        profile=tribo_fonts.check(json.loads(result.stdout))
    except (OSError,ValueError,TypeError,subprocess.SubprocessError) as exc:
        raise HTTPException(503,'fontconfig_failed') from exc
    return dict(profile=profile,defaults=tribo_fonts.DEFAULTS,catalog=tribo_fonts.CATALOG)


@router.get('/fonts')
def get_fonts():
    with lock:
        return font_profile()


@router.post('/fonts')
async def save_fonts(request:Request,profile:dict):
    import asyncio
    import tribo_windows
    from paje_screen import local
    local(request)
    def save():
        with lock:
            return font_profile(profile)
    data=await asyncio.to_thread(save)
    stamp=tribo_windows.generation(user().pw_name)
    for socket in [tribo_windows.kiosk.get(stamp),*list(tribo_windows.peers.get(stamp,()))]:
        if socket:
            try:
                await asyncio.wait_for(socket.send_json({'op':'fonts'}),1)
            except (RuntimeError,OSError,asyncio.TimeoutError):
                pass
    return data


@router.get('/fonts/google')
def google_fonts(family:str='',license:bool=False):
    import tribo_google_fonts as google
    from fastapi.responses import Response
    try:
        items,stale=google.catalog()
        if not family:
            return dict(items=items,stale=stale)
        name=items[family]['name']
        if license:
            return Response(google.manifest(name)[1],media_type='text/plain')
        return Response(google.preview(name),media_type='application/octet-stream',
                        headers={'Cache-Control':'private, max-age=86400'})
    except (KeyError,ValueError,OSError) as exc:
        raise HTTPException(502,'font_download_failed') from exc


@router.post('/fonts/google')
def install_google_font(request:Request,family:str):
    from paje_screen import local
    import tribo_fonts
    import tribo_google_fonts as google
    local(request)
    try:
        info=google.install(family,tribo_fonts.ROOT)
    except (KeyError,ValueError,OSError) as exc:
        raise HTTPException(502,'font_download_failed') from exc
    with lock:
        tribo_fonts.CATALOG[family]=info
        profile=font_profile()['profile']
        if family not in profile['installed']:
            profile['installed'].append(family)
        return font_profile(profile)


from typing import Literal
ThemeName = Literal['dark','light','high-contrast']
TOKEN_KEYS = {line.strip().split(':',1)[0] for line in
              ((HERE/'ui' if (HERE/'ui').is_dir() else HERE.parent.parent/'web')/
               'paje-ui/css/tokens.css').read_text().splitlines()
              if line.strip().startswith(('--paje-color-', '--paje-volume-', '--paje-fs-'))}


class Appearance(Strict):
    theme: ThemeName
    palettes: dict[ThemeName,dict[str,str]]
    icons: Literal['original','mono','vivid']
    iconSize: Literal[40,48,56]
    cursor: Literal['system','graphite','snow','lagoon','amber','custom']
    cursorColor: str = Field(default='#a477ff',pattern=r'^#[0-9a-fA-F]{6}$')
    size: Literal[24,32,40,48]
    radius: Literal['native','square','soft']
    spacing: Literal['native','compact','roomy']


@router.get('/appearance')
def appearance():
    with lock:
        return config().get('appearance')


@router.post('/appearance')
async def set_appearance(request:Request,settings:Appearance):
    import asyncio
    import tribo_windows
    from paje_screen import local
    local(request)
    for palette in settings.palettes.values():
        if any(k not in TOKEN_KEYS or not re.fullmatch('#[0-9a-fA-F]{6}',v) for k,v in palette.items()):
            raise HTTPException(422,'invalid_color')
    data=settings.model_dump()
    with lock:
        state=config()
        previous=state.get('appearance',{})
        def apply_pointer(p):
            run(sys.executable,'-I',str(HERE/'tribo_cursor_theme.py'),p.get('cursor','graphite'),
                str(p.get('size',32)),p.get('cursorColor','#a477ff'),graphical=True)
        def pointer_key(p):
            style=p.get('cursor','graphite')
            return style,p.get('size',32),p.get('cursorColor') if style=='custom' else None
        if pointer_key(previous)!=pointer_key(data):
            apply_pointer(data)
        state['appearance']=data
        try:
            save(state)
        except OSError:
            apply_pointer(previous)
            raise
        stamp=tribo_windows.generation(user().pw_name)
    for socket in [tribo_windows.kiosk.get(stamp),*list(tribo_windows.peers.get(stamp,()))]:
        if socket:
            try:
                await asyncio.wait_for(socket.send_json({'op':'appearance','profile':data}),1)
            except (RuntimeError,OSError,asyncio.TimeoutError):
                pass
    return data


class NotificationColors(Strict):
    info: str = Field(default='', pattern=r'^(#[a-fA-F0-9]{6})?$')
    success: str = Field(default='', pattern=r'^(#[a-fA-F0-9]{6})?$')
    warning: str = Field(default='', pattern=r'^(#[a-fA-F0-9]{6})?$')
    error: str = Field(default='', pattern=r'^(#[a-fA-F0-9]{6})?$')
    background: str = Field(default='', pattern=r'^(#[a-fA-F0-9]{6})?$')


class Notifications(Strict):
    position: str = Field(default='bottom-right',pattern=r'^(top|middle|bottom)-(left|center|right)$')
    mode: str = Field(default='timer',pattern=r'^(timer|confirm|close)$')
    seconds: int = Field(default=5,ge=1,le=60)
    animation: str = Field(default='slide',pattern=r'^(slide|fade|none)$')
    colors: NotificationColors = Field(default_factory=NotificationColors)


@router.get('/notifications')
def notifications():
    with lock:
        return Notifications.model_validate(config().get('notifications',{}))


@router.post('/notifications')
async def set_notifications(request:Request, settings:Notifications):
    return await store_profile(request, 'notifications', settings.model_dump())


async def store_profile(request, key, data):
    import asyncio
    import tribo_windows
    from paje_screen import local
    local(request)
    with lock:
        state=config()
        if key == 'windows' and not data.get('restoreSession'):
            state.pop('desktopSession', None)
        state[key]=data
        save(state)
        stamp=tribo_windows.generation(user().pw_name)
    for socket in [tribo_windows.kiosk.get(stamp),*list(tribo_windows.peers.get(stamp,()))]:
        if socket:
            try:
                await asyncio.wait_for(socket.send_json({'op':key,'profile':data}),1)
            except (RuntimeError,OSError,asyncio.TimeoutError):
                pass
    return data


class WindowSplit(Strict):
    horizontal: int = Field(default=50, ge=20, le=80)
    vertical: int = Field(default=50, ge=20, le=80)


class WindowLayout(WindowSplit):
    name: str = Field(min_length=1, max_length=40, pattern=r'\S')


class WindowPreferences(WindowSplit):
    restoreSession: bool = False
    layouts: list[WindowLayout] = Field(default_factory=list, max_length=24)
    remember: bool = True
    dividers: bool = True
    focus: str = Field(default='click', pattern='^(click|hover)$')
    double: str = Field(default='maximize', pattern='^(maximize|minimize|none)$')
    buttons: str = Field(default='left', pattern='^(left|right)$')
    opening: str = Field(default='cascade', pattern='^(center|cascade)$')
    snap: bool = True
    preview: bool = True
    corners: bool = True
    gap: int = Field(default=8, ge=0, le=24)


@router.get('/windows')
def window_preferences():
    with lock:
        return WindowPreferences.model_validate(config().get('windows', {}))


@router.post('/windows')
async def set_window_preferences(request: Request, settings: WindowPreferences):
    return await store_profile(request, 'windows', settings.model_dump())


class WindowGeometry(Strict):
    app: str = Field(pattern=r'^[a-zA-Z0-9_.-]{1,160}$')
    bounds: list[float] = Field(min_length=4, max_length=4)
    tile: str | None = Field(default=None, pattern='^(left|right|top|bottom|top-left|top-right|bottom-left|bottom-right)$')


@router.get('/windows/geometry')
def window_geometry():
    with lock:
        return config().get('geometry', {})


@router.post('/windows/geometry')
def save_geometry(request: Request, item: WindowGeometry):
    from paje_screen import local
    local(request)
    if not all(0 <= n <= 1 for n in item.bounds) or min(item.bounds[2:]) <= 0:
        raise HTTPException(422, 'invalid bounds')
    with lock:
        state = config()
        if state.get('windows', {}).get('remember', True):
            entries = state.setdefault('geometry', {})
            entries.pop(item.app, None)
            entries[item.app] = item.model_dump(exclude={'app'})
            if len(entries) > 256:
                del entries[next(iter(entries))]
            save(state)
    return {'ok': True}


@router.post('/windows/split')
async def save_split(request: Request, split: WindowSplit):
    settings = window_preferences().model_dump()
    settings.update(split.model_dump())
    return await store_profile(request, 'windows', settings)


class SessionWindow(WindowGeometry):
    app: str = Field(pattern=r'^(loja|web-[a-z0-9-]{1,150})$')
    space: int = Field(ge=0, le=7)
    minimized: bool
    maximized: bool
    focused: bool


class DesktopSession(Strict):
    count: int = Field(ge=1, le=8)
    space: int = Field(ge=0, le=7)
    windows: list[SessionWindow] = Field(max_length=128)


def require_desktop(request):
    import desktop_auth
    if request.client.host != '127.0.0.1' or not desktop_auth.authorized(request):
        raise HTTPException(403, 'desktop_session_required')


@router.get('/windows/session')
def read_session(request: Request):
    with lock:
        require_desktop(request)
        state = config()
        preferences = WindowPreferences.model_validate(state.get('windows', {}))
        return {'preferences': preferences, 'startup': state.get('desktop', {}).get('mode', 'desktop'),
                'session': state.get('desktopSession') if preferences.restoreSession else None}


@router.post('/windows/session')
def write_session(request: Request, snapshot: DesktopSession):
    from paje_screen import local
    local(request)
    if snapshot.space >= snapshot.count or any(
        w.space >= snapshot.count or not all(0 <= n <= 1 for n in w.bounds)
        or min(w.bounds[2:]) <= 0 for w in snapshot.windows
    ):
        raise HTTPException(422, 'invalid_window_layout')
    with lock:
        require_desktop(request)
        state = config()
        if not state.get('windows', {}).get('restoreSession'):
            return {'saved': False}
        state['desktopSession'] = snapshot.model_dump()
        save(state)
    return {'saved': True}


class DesktopStart(Strict):
    mode: str = Field(default='desktop', pattern='^(desktop|root)$')


@router.get('/desktop')
def desktop_start():
    with lock:
        return DesktopStart.model_validate(config().get('desktop', {}))


@router.post('/desktop')
async def set_desktop_start(request: Request, settings: DesktopStart):
    return await store_profile(request, 'desktop', settings.model_dump())
