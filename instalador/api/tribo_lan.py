"""Authenticated LAN diagnostics for an installed Tribo system."""
import grp
import html
import pwd
import re
import socket
import subprocess
import threading
import time

from fastapi import Depends, APIRouter, HTTPException
from fastapi.responses import HTMLResponse
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from partition_admin import verify_password

router = APIRouter()
basic = HTTPBasic()
auth_lock = threading.Lock()
retry_after = 0.0


def administrator(credentials: HTTPBasicCredentials = Depends(basic)):
    global retry_after
    with auth_lock:
        if time.monotonic() < retry_after:
            raise HTTPException(429, headers={'Retry-After':'2'})
        try:
            user = pwd.getpwnam(credentials.username)
            wheel = grp.getgrnam('wheel')
            allowed = user.pw_uid >= 1000 and (user.pw_gid == wheel.gr_gid or user.pw_name in wheel.gr_mem)
        except (KeyError, ValueError):
            allowed = False
        if not allowed or not verify_password(credentials.username, credentials.password):
            retry_after = time.monotonic() + 2
            raise HTTPException(401, headers={'WWW-Authenticate':'Basic realm="Tribo OS"'})

    return credentials.username

def read(command):
    result = subprocess.run(command, capture_output=True, text=True, timeout=8)
    if result.returncode:
        raise HTTPException(503, 'Serviço de descoberta indisponível')
    return result.stdout


@router.get('/diagnostico', response_class=HTMLResponse, dependencies=[Depends(administrator)])
def overview():
    name = html.escape(socket.gethostname())
    ips = re.findall(r'\binet (\d+(?:\.\d+){3})',read(['/sbin/ifconfig','-a']))
    ips = ', '.join(ip for ip in ips if not ip.startswith('127.'))
    return HTMLResponse(f'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>{name} · Tribo OS</title><main><h1>{name}</h1><p>Tribo OS · {ips}</p><a href="/rede">Descobrir computadores e impressoras</a></main></html>',headers={'Cache-Control':'no-store'})


@router.get('/rede', response_class=HTMLResponse, dependencies=[Depends(administrator)])
def discovery():
    try:
        lines = read(['/usr/local/bin/avahi-browse','-artp']).splitlines()
    except subprocess.TimeoutExpired:
        raise HTTPException(503,'A descoberta excedeu o tempo de espera')
    rows = set()
    for line in lines:
        fields = line.split(';')
        if len(fields) >= 9 and fields[0] == '=' and fields[4] in ('_ssh._tcp','_https._tcp','_ipp._tcp','_ipps._tcp','_printer._tcp','_workstation._tcp'):
            rows.add(tuple(html.escape(v) for v in (fields[3],fields[4],fields[6],fields[7],fields[8])))
    items = ''.join('<tr>'+''.join('<td>'+v+'</td>' for v in row)+'</tr>' for row in sorted(rows))
    return '<html lang="pt-BR"><meta charset="utf-8"><title>Rede · Tribo OS</title><h1>Serviços na rede local</h1>'+('<table><tr><th>Nome</th><th>Serviço</th><th>Host</th><th>Endereço</th><th>Porta</th></tr>'+items+'</table>' if rows else '<p>Nenhum serviço encontrado.</p>')+'<p><a href="/">Voltar</a></p></html>'
