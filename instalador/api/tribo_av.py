"""Local, bounded video boot trial and explicit per-output audio verification."""
import hashlib
import json
import logging
import math
import os
from pathlib import Path
import struct
import subprocess
import time
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Request
import paje_screen as screen
import tribo_audio as audio

router = APIRouter(prefix='/api/hardware')
attempt = Path('/var/db/tribo-video-attempt')
verified = Path('/var/db/tribo-video-confirmed.json')
boot = Path(os.environ.get('TRIBO_BOOT_DIR', '/nonexistent')) / 'av-test'
seconds = 20
log = logging.getLogger('tribo.hardware')
recovery = Path(__file__).with_name('tribo-xorg-recovery.sh')


def write(path, value):
    tmp = path.with_suffix('.writing')
    tmp.write_text(json.dumps(value)+'\n')
    tmp.replace(path)


def read(path):
    try:
        value = json.loads(path.read_text())
        return value if isinstance(value, dict) else {}
    except (ValueError, OSError):
        return {}


def signature(screens):
    # Track the module as well as the connector; an upgrade needs a fresh test.
    cards = Path('/etc/tribo-video.json')
    key = hashlib.sha256(cards.read_bytes())
    for card in json.loads(cards.read_text()):
        driver = card.get('driver')
        if driver not in ('amdgpu','radeonkms','i915kms','nvidia-modeset'):
            continue
        module = Path('/boot/modules') / (driver+'.ko')
        if module.is_file():
            key.update(str(module.stat().st_mtime_ns).encode())
    key.update(json.dumps([(s['saida'],s['id']) for s in screens]).encode())
    return key.hexdigest()


def fallback(reason):
    if not attempt.exists():
        return
    try:
        mode = (boot.parent / 'x-mode').read_text().strip()
        boot.unlink()
    except FileNotFoundError:
        return
    write(attempt, {'reason':reason})
    log.error('Tribo: %s. Restaurando o vídeo anterior.', reason)
    subprocess.run(['/bin/sh', '-c', '. "$1"; tribo_video_quarantine "$2"; tribo_video_reboot_once "$2"',
                    'tribo-video', str(recovery), mode])


def watch():
    # Independent of Firefox and Uvicorn. The greeter may wait indefinitely.
    start = time.monotonic()
    while boot.exists() and attempt.exists():
        state = read(boot)
        if state.get('deadline'):
            if time.monotonic() > state['deadline'] + 3:
                fallback('Confirmação de vídeo ausente')
                return
        elif time.monotonic()-start > 65:
            try:
                if screen.active_ports(screen.topology()):
                    finish()
                    return
            except (OSError, RuntimeError, ValueError, subprocess.SubprocessError):
                pass
            fallback('Nenhuma saída de vídeo ativa')
            return
        time.sleep(1)


def local(request):
    if (request.client.host != '127.0.0.1' or request.url.port != 8000 or
            request.headers.get('origin') != 'http://127.0.0.1:8000'):
        raise HTTPException(403, 'Somente no monitor local')


def finish():
    try:
        mode = (boot.parent / 'x-mode').read_text().strip()
        boot.unlink()
    except FileNotFoundError:
        return
    subprocess.run(['/bin/sh', '-c', '. "$1"; tribo_video_remember "$2"',
                    'tribo-video', str(recovery), mode], check=True)
    attempt.unlink(missing_ok=True)


def begin(screens):
    state = {'token':uuid4().hex, 'deadline':time.monotonic()+seconds,
             'screens':screens, 'signature':signature(screens)}
    write(boot,state)
    log.info('Teste de vídeo iniciado: %s', screens)
    return state


def expire(token):
    with screen.lock:
        trial = read(boot)
        if not token or trial.get('token') != token:
            return
        try:
            ports = screen.active_ports(screen.topology())
            if len(ports)==1 and not trial.get('second'):
                port = ports[0]
                for mode in ('1280x720','1024x768','800x600'):
                    if mode == port['atual'] or mode not in port['modos']:
                        continue
                    rate = next((v for v in port['frequencias'][mode] if v in ('60','60.00','59.94')),None)
                    if not rate:
                        continue
                    screen.display(mode,'normal',rate,port['saida'])
                    next_trial = begin(screen.snapshot(screen.topology()))
                    next_trial['second'] = True
                    write(boot,next_trial)
                    schedule(next_trial)
                    return
        except (ValueError, RuntimeError, OSError, subprocess.SubprocessError):
            log.exception('Modo alternativo não disponível')
        fallback('Vídeo não confirmado')


def schedule(trial):
    from threading import Timer
    timer = Timer(max(0,trial['deadline']-time.monotonic()),expire,(trial['token'],))
    timer.daemon = True
    timer.start()


@router.post('/boot')
def status(request: Request):
    local(request)
    with screen.lock:
        if not boot.exists():
            if attempt.exists():
                return {'stage':'basic','reason':read(attempt).get('reason','')}
            return {'stage':'done'}
        trial = read(boot)
        if not trial.get('token'):
            screens = screen.snapshot(screen.topology())
            if not screens:
                return {'stage':'waiting'}
            known = read(verified)
            if signature(screens)==known.get('signature') and screens==screen.read_profile():
                finish()
                return {'stage':'check-audio'}
            trial = begin(screens)
            schedule(trial)
        return {'stage':'video','token':trial['token'],'screens':trial['screens'],'second':trial.get('second',False),
                'left':max(0,math.ceil(trial['deadline']-time.monotonic()))}


@router.post('/video')
def video(request: Request, token: str, keep: bool):
    local(request)
    with screen.lock:
        trial = read(boot)
        if not token or trial.get('token')!=token or time.monotonic()>=trial['deadline']:
            raise HTTPException(409)
        if not keep:
            expire(token)
            return {'stage':'waiting'}
        screens = screen.snapshot(screen.topology())
        if not screens or screens!=trial['screens']:
            raise HTTPException(409,'Tela alterada durante o teste')
        screen.save_screens(screens)
        write(verified,{'signature':trial['signature']})
        finish()
        log.info('Perfil de vídeo confirmado')
        return {'stage':'audio'}


@router.post('/retry')
def retry(request: Request):
    local(request)
    if not attempt.exists() or boot.exists():
        raise HTTPException(409)
    attempt.unlink()
    for name in ('tribo-xorg-quarantine', 'tribo-xorg-safe-reboot'):
        (attempt.parent / name).unlink(missing_ok=True)
    return {'stage':'next-boot'}


@router.post('/tone')
def tone(request: Request, name: str):
    local(request)
    user = audio.account()
    with audio.lock:
        if not any(d['kind']=='sink' and d['name']==name for d in audio.devices(user)):
            raise HTTPException(404)
        # Stream only to the requested sink, never change mute, volume or default.
        data = b''.join(struct.pack('<h',round(1500*math.sin(math.pi*t/12000)*
                       math.sin(2*math.pi*hz*t/48000)))
                       for hz in (330,440,550) for t in range(12000))
        try:
            subprocess.run(['/usr/local/bin/pacat','--playback','--device='+name,
                            '--rate=48000','--channels=1','--format=s16le'],
                           input=data,timeout=4,check=True,**audio.session(user))
        except (OSError,subprocess.SubprocessError) as exc:
            raise HTTPException(503,'Falha no teste de áudio') from exc
    return {'ok':True}


if __name__=='__main__':
    watch()
