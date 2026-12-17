"""PulseAudio controls scoped to the active desktop account."""
import json
import os
import pwd
import re
from pathlib import Path
import subprocess
from threading import Lock
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from tribo_audio_ports import detect
from desktop_auth import account_file, active

router = APIRouter(prefix='/api/audio')
lock = Lock()


class Change(BaseModel):
    kind: Literal['sink', 'source']
    name: str = Field(min_length=1, max_length=255)
    volume: int | None = Field(None, ge=0, le=100, strict=True)
    mute: bool | None = Field(None, strict=True)
    default: bool = False


def session(user):
    machine = Path('/var/lib/dbus/machine-id').read_text().strip()
    socket = Path(user.pw_dir)/'.config'/'pulse'/(machine+'-runtime')/'native'
    return dict(user=user.pw_uid, group=user.pw_gid, capture_output=True,
                extra_groups=os.getgrouplist(user.pw_name,user.pw_gid),cwd='/',
                env={'PULSE_SERVER':'unix:'+str(socket),'HOME':user.pw_dir,
                     'USER':user.pw_name,'PATH':'/usr/local/bin:/usr/bin:/bin','LC_ALL':'C.UTF-8'})


def pulse(user, *args):
    try:
        result = subprocess.run(['/usr/local/bin/pactl', *args], check=True,
                                timeout=3, **session(user))
        return json.loads(result.stdout) if result.stdout.strip() else None
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        raise HTTPException(503, 'audio_unavailable') from exc


def devices(user):
    info = pulse(user, '-f', 'json', 'info')
    items = []
    for kind in ('sink', 'source'):
        for dev in pulse(user, '-f', 'json', 'list', kind+'s'):
            if dev['name'].endswith('.monitor'):
                continue
            volume = max((v['value'] for v in dev['volume'].values()), default=0)
            items.append(dict(connected=detect(dev) if kind=='sink' else None, index=dev['index'], kind=kind, name=dev['name'], label=dev['description'],
                              default=dev['name']==info['default_'+kind+'_name'],
                              volume=round(volume*100/65536), mute=dev['mute']))
    return items


def account():
    if not active.exists():
        raise HTTPException(409, 'inactive_session')
    try:
        user = pwd.getpwnam(account_file.read_text().strip())
    except (KeyError, OSError) as exc:
        raise HTTPException(409, 'inactive_session') from exc
    if user.pw_uid == 0:
        raise HTTPException(403, 'invalid_session')
    return user


def select_output(user, items, name):
    previous = next((d for d in items if d['kind']=='sink' and d['default']), None)
    streams = pulse(user,'-f','json','list','sink-inputs') or []
    pulse(user,'set-default-sink',name)
    for stream in streams:
        if previous and str(stream['sink']) == str(previous['index']):
            try:
                pulse(user,'move-sink-input',str(stream['index']),name)
            except HTTPException:
                # Streams can finish or follow the new default automatically.
                remaining = pulse(user,'-f','json','list','sink-inputs') or []
                if any(s['index']==stream['index'] and s['sink']==stream['sink'] for s in remaining):
                    raise


def preference_file(user):
    return Path('/var/db/tribo-audio') / f'{user.pw_uid}.json'


def preferences(user):
    try:
        return json.loads(preference_file(user).read_text())
    except (OSError, ValueError):
        return {}


def identity(device):
    return re.sub(r'^\d+\s*-\s*', '', device['label'])


def remember(user, device):
    path = preference_file(user)
    path.parent.mkdir(mode=0o700,exist_ok=True)
    saved = preferences(user)
    saved[device['kind']] = dict(label=identity(device), name=device['name'])
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(saved))
    tmp.replace(path)


def resolve_output(user):
    items = devices(user)
    saved = preferences(user)
    changed = False
    for kind in ('sink','source'):
        group = [i for i in items if i['kind']==kind]
        old = next((i for i in group if i['default']),None)
        pref = saved.get(kind,{})
        matches = [i for i in group if identity(i)==pref.get('label')]
        chosen = matches[0] if len(matches)==1 else next((i for i in matches if i['name']==pref.get('name')),None)
        live = [i for i in group if i['connected'] is True]
        # Unconfirmed pins need a positive test before replacing a saved choice.
        if not chosen and len(live)==1 and old and old['connected'] is False:
            chosen = live[0]
        if chosen and chosen != old:
            if kind=='sink':
                select_output(user,items,chosen['name'])
            else:
                pulse(user,'set-default-source',chosen['name'])
            changed = True
    return devices(user) if changed else items


@router.get('')
def read_audio():
    with lock:
        return resolve_output(account())


@router.post('')
def change_audio(change: Change):
    with lock:
        user = account()
        kind, name = change.kind, change.name
        items = devices(user)
        device = next((d for d in items if d['kind']==kind and d['name']==name),None)
        if device is None:
            raise HTTPException(404, 'audio_device_missing')
        if change.volume is not None:
            pulse(user, 'set-'+kind+'-volume', name, str((change.volume*65536+99)//100))
        if change.mute is not None:
            pulse(user, 'set-'+kind+'-mute', name, str(int(change.mute)))
        if change.default:
            if kind=='sink':
                select_output(user,items,name)
            else:
                pulse(user, 'set-default-source', name)
            remember(user, device)
        return devices(user)
