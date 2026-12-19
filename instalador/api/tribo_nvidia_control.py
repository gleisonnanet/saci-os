"""Confirm and signal a live NVIDIA GPU process from the local desktop."""

import grp
import json
import logging
import os
from pathlib import Path
import platform
import pwd
import subprocess
import threading
import time
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, SecretStr

from desktop_auth import authorized
from partition_admin import verify_password
from tribo_gpu import TelemetryError, driver_snapshot, gpu_processes, process_table, snapshot

router = APIRouter(prefix='/api/nvidia-smi')
APP_ID = 'tribo-os--01fc47e375f747a89cae11431b05cc25'
ACCOUNT = Path('/etc/saci-session-user')
RECEIPT = Path('/var/db/saci-webapps') / APP_ID / '.origem-git.json'
SUDO = Path('/usr/local/bin/sudo')
logger = logging.getLogger(__name__)
authentication_lock = threading.Lock()
next_auth = 0.0


class Target(BaseModel):
    pid: int = Field(gt=1, le=2_147_483_647, strict=True)
    identity: str = Field(pattern=r'^[0-9a-f]{64}$')


class Termination(Target):
    action: Literal['term', 'kill']
    password: SecretStr
    confirmed: Literal[True]


def session_account(request, *, control=False):
    if (platform.system() != 'FreeBSD' or not request.client or request.client.host != '127.0.0.1'
            or request.url.netloc != '127.0.0.1:8000' or not authorized(request)):
        raise HTTPException(403, 'Disponível somente no desktop local autenticado.')
    if control and (request.headers.get('origin') != 'http://127.0.0.1:8000'
                    or request.headers.get('content-type', '').split(';', 1)[0] != 'application/json'):
        raise HTTPException(403, 'Abra o painel local de confirmação.')
    try:
        receipt = json.loads(RECEIPT.read_text())
        user = pwd.getpwnam(ACCOUNT.read_text().strip())
    except (OSError, ValueError, KeyError):
        raise HTTPException(403, 'Aplicativo ou sessão local indisponível.') from None
    if (not isinstance(receipt, dict) or receipt.get('id') != APP_ID or receipt.get('publicador') != 'tribo-os'
            or user.pw_uid < 1000 or user.pw_name in ('nobody', 'visitante') or user.pw_shell.endswith('nologin')):
        raise HTTPException(403, 'Aplicativo ou conta local não autorizado.')
    return user


def administrator(user):
    try:
        wheel = grp.getgrnam('wheel')
    except KeyError:
        return False
    return SUDO.is_file() and (user.pw_gid == wheel.gr_gid or user.pw_name in wheel.gr_mem)


def current_target(value):
    try:
        using_gpu = gpu_processes(driver_snapshot())
        local = process_table().get(value.pid)
    except (TelemetryError, OSError, subprocess.SubprocessError) as error:
        raise HTTPException(503, 'Falha ao confirmar o processo na GPU.') from error
    if value.pid not in using_gpu or not local or local['identity'] != value.identity:
        raise HTTPException(409, 'O processo mudou ou saiu da GPU. Atualize a lista.')
    if local['protected']:
        raise HTTPException(403, 'Esse processo do sistema ou da sessão gráfica está protegido.')
    return local


@router.get('/capabilities')
def capabilities(request: Request):
    user = session_account(request)
    return {'uid': user.pw_uid, 'administrator': os.geteuid() == 0 and administrator(user),
            'control': os.geteuid() == 0, 'panel': '/nvidia-process-control.html'}


@router.get('/telemetria')
def telemetry(request: Request):
    session_account(request)
    try:
        return snapshot()
    except TelemetryError as error:
        raise HTTPException(503, str(error)) from error


@router.post('/inspecionar')
def inspect(value: Target, request: Request):
    user = session_account(request, control=True)
    local = current_target(value)
    elevated = user.pw_uid != local['uid']
    if elevated and not administrator(user):
        raise HTTPException(403, 'A conta atual não pode encerrar processos de outra conta.')
    return {'pid': value.pid, 'name': local['name'], 'owner': local['owner'], 'elevated': elevated}


@router.post('/encerrar')
def terminate(value: Termination, request: Request):
    global next_auth
    user = session_account(request, control=True)
    if os.geteuid() != 0:
        raise HTTPException(503, 'O serviço local de administração não está disponível.')
    password = value.password.get_secret_value()
    with authentication_lock:
        now = time.monotonic()
        if now < next_auth:
            raise HTTPException(429, 'Aguarde antes de tentar novamente.')
        next_auth = now + 2
        if any(char in password for char in '\r\n\x00') or not verify_password(user.pw_name, password):
            raise HTTPException(403, 'Confira a senha da conta ativa.')
    local = current_target(value)
    elevated = user.pw_uid != local['uid']
    if elevated and not administrator(user):
        raise HTTPException(403, 'A conta atual não tem permissão de administrador.')
    if session_account(request, control=True).pw_uid != user.pw_uid:
        raise HTTPException(409, 'A sessão mudou antes do encerramento.')
    # Recheck identity just before signaling. The ordinary path also drops UID
    # before sending the signal so the kernel enforces process ownership.
    try:
        latest = process_table().get(value.pid)
        if not latest or latest['identity'] != value.identity or latest['protected']:
            raise HTTPException(409, 'O processo mudou antes do encerramento.')
        command = ['/bin/kill', {'term': '-TERM', 'kill': '-KILL'}[value.action], str(value.pid)]
        groups = []
        password_input = None
        if elevated:
            command = [str(SUDO), '-S', '-k', '-p', '', '-u', 'root', '--', *command]
            groups = os.getgrouplist(user.pw_name, user.pw_gid)
            password_input = (password + '\n').encode()
        subprocess.run(command, user=user.pw_uid, group=user.pw_gid, extra_groups=groups,
                       input=password_input, capture_output=True, check=True, timeout=5)
    except ProcessLookupError:
        raise HTTPException(409, 'O processo já terminou.') from None
    except (PermissionError, subprocess.CalledProcessError):
        raise HTTPException(403, 'O FreeBSD recusou o encerramento do processo.') from None
    except (OSError, subprocess.SubprocessError) as error:
        raise HTTPException(503, 'Falha ao enviar o sinal ao processo.') from error
    logger.info('Sinal GPU %s enviado ao PID %d pela conta %s (elevado=%s)',
                value.action, value.pid, user.pw_name, elevated)
    return {'sent': True, 'pid': value.pid}
