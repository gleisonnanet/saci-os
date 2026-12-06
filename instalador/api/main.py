"""Read-only installer API, serving the bundled UI and validating its selections."""
from pathlib import Path
import platform
import re
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

app = FastAPI(title='Saci OS Installer')

class Account(BaseModel):
    username: str = Field(min_length=1, max_length=32, pattern=r'^[a-z_][a-z0-9_-]*$')
    full_name: str = Field(min_length=1, max_length=128)
    hostname: str = Field(min_length=1, max_length=63, pattern=r'^[a-zA-Z0-9][a-zA-Z0-9-]*$')
    uid: int | None = Field(default=None, ge=1000, le=60000)
    primary_group: str = ''
    extra_groups: str = ''
    login_class: str = 'default'
    shell: str = '/bin/sh'
    home: str = ''
    mode: str = ''
    locked: bool = False

@app.get('/api/status')
def status():
    return {'status':'ok','product':'Saci OS Installer','stage':'visual-validation','installation_enabled':False}

@app.get('/api/system')
def system():
    return {'os':platform.system(),'release':platform.release(),'architecture':platform.machine()}

@app.post('/api/validate/account')
def validate_account(account: Account):
    if account.shell not in {'/bin/sh','/bin/csh','/bin/tcsh','/usr/sbin/nologin'}:
        raise HTTPException(422,'Unsupported shell')
    for group in [account.primary_group,*account.extra_groups.replace(',',' ').split()]:
        if group and not re.fullmatch(r'[a-z_][a-z0-9_-]*',group):
            raise HTTPException(422,'Invalid group name')
    if account.home and not re.fullmatch(r'/home/[a-zA-Z0-9_-]+',account.home):
        raise HTTPException(422,'Invalid home path')
    if account.mode and not re.fullmatch(r'0?[0-7]{3}',account.mode):
        raise HTTPException(422,'Invalid home mode')
    return {'valid':True,'account':account.model_dump() | {'home':account.home or '/home/'+account.username,'primary_group':account.primary_group or account.username}}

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
    mode: Literal['erase','preserve']

class Licenses(BaseModel):
    acknowledged: bool

steps = ('language','welcome','location','account','disk','licenses','review')
configuration = {}
current = 0
revision = 0
changed = asyncio.Condition()

def snapshot():
    return {'step':steps[current], 'index':current, 'revision':revision,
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

@app.post('/api/setup/welcome')
async def welcome():
    return await advance('welcome',{})

@app.post('/api/setup/location')
async def location(value: Location):
    validate_timezone(value.timezone)
    return await advance('location',value.model_dump())

@app.post('/api/setup/account')
async def account(value: Account):
    return await advance('account',validate_account(value)['account'])

@app.post('/api/setup/disk')
async def disk(value: DiskPlan):
    return await advance('disk',value.model_dump())

@app.post('/api/setup/licenses')
async def licenses(value: Licenses):
    if not value.acknowledged:
        raise HTTPException(422,'Acknowledgement required')
    return await advance('licenses',value.model_dump())

@app.post('/api/setup/back')
async def back():
    global current, revision
    async with changed:
        if not current:
            raise HTTPException(409,'Already at first step')
        current -= 1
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

@app.post('/api/setup/install')
async def install(request: Request, authorization: str = Header(default='')):
    global installation
    kiosk_confirmation = (
        request.client is not None and request.client.host == '127.0.0.1'
        and request.headers.get('origin') == 'http://127.0.0.1:8000'
        and request.headers.get('sec-fetch-site') == 'same-origin'
        and request.headers.get('x-saci-confirm') == 'erase-lab-target'
    )
    # Instalação remota (fora do quiosque) só com um token gravado na mídia de
    # teste em /usr/local/etc/saci-install-token. O repositório não traz esse
    # arquivo: sem ele, apenas o navegador do próprio quiosque instala.
    remote_token = _install_token()
    remote_ok = bool(remote_token) and hmac.compare_digest(authorization.encode(), ('Bearer ' + remote_token).encode())
    if not kiosk_confirmation and not remote_ok:
        raise HTTPException(403)
    if current != 6 or configuration.get('disk',{}).get('mode') != 'erase':
        raise HTTPException(409,'Review an erase plan first')
    if installation is not None:
        raise HTTPException(409,'Already started')
    account = configuration['account']
    if account['username'] != 'kiosk' or account['hostname'] != 'saci-lab' or configuration['location']['timezone'] != 'America/Sao_Paulo':
        raise HTTPException(422,'This lab image supports only the fixed kiosk profile')
    with open('/tmp/saci-install.log','wb') as log:
        installation = subprocess.Popen(['/bin/sh','/usr/local/sbin/saci-install-lab'],stdout=log,stderr=subprocess.STDOUT)
    return {'started':True}

@app.get('/api/setup/install/status')
def install_status():
    receipt = Path('/var/log/saci-install.log')
    if installation is None and Path('/etc/saci-desktop').is_file() and receipt.is_file():
        return {'started': True, 'exit': 0, 'log': receipt.read_text(errors='replace')[-2000:]}
    return {'started': installation is not None,'exit': installation.poll() if installation else None,'log':Path('/tmp/saci-install.log').read_text(errors='replace')[-2000:] if installation else ''}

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

from paje_screen import router as screen_router
app.include_router(screen_router)
app.mount('/',StaticFiles(directory=ui,html=True),name='ui')
