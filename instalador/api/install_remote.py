"""Temporary, locally enabled HTTPS listener for the installation wizard."""
import asyncio
import base64
from contextlib import contextmanager
import hashlib
import hmac
import ipaddress
from pathlib import Path
import re
import secrets
import socket
import ssl
import subprocess
import tempfile

import uvicorn
from fastapi import HTTPException, Request
from starlette.responses import Response
from qrcodegen import QrCode

PORT = 8443
ASSETS = {'/', '/index.html', '/style.css', '/timezones-data.js', '/app.js', '/monitor.js',
          '/tribo-mark.svg', '/world-map.svg', '/paje-ui/css/tokens.css', '/paje-ui/css/elements.css'}
STEPS = {'', '/language', '/welcome', '/location', '/account', '/disk/options',
         '/disk', '/licenses', '/events', '/back', '/install', '/install/status', '/reboot'}


def access_text(url, password, fingerprint):
    return f"Tribo OS\n{url}\nLogin: tribo\nSenha / Password: {password}\nSHA-256: {fingerprint}\n"


def qr_image(text):
    code = QrCode.encode_text(text, QrCode.Ecc.MEDIUM)
    size = code.get_size()
    path = ''.join(f'M{x+4},{y+4}h1v1h-1z' for y in range(size)
                   for x in range(size) if code.get_module(x, y))
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size+8} {size+8}" '
           f'shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/>'
           f'<path d="{path}"/></svg>')
    return 'data:image/svg+xml;base64,' + base64.b64encode(svg.encode()).decode()


class Listener(uvicorn.Server):
    @contextmanager
    def capture_signals(self):
        yield

    def install_signal_handlers(self):
        pass


def attach(app):
    server = None
    task = None
    password = ''
    fingerprint = ''
    addresses = []

    async def gate(scope, receive, send):
        headers = dict(scope.get('headers', []))
        path = scope.get('path', '')
        host = headers.get(b'host', b'').decode('latin1')
        credential_text = path == '/api/installer/access.txt' and scope['method'] == 'GET'
        allowed = credential_text or path in ASSETS or path == '/api/validate/account' or (
            path.startswith('/api/setup') and path[len('/api/setup'):] in STEPS)
        if not password or not allowed or host not in [f'{ip}:{PORT}' for ip in addresses]:
            response = Response(status_code=403)
        elif not hmac.compare_digest(headers.get(b'authorization', b''),
                                     b'Basic ' + base64.b64encode(('tribo:' + password).encode())):
            response = Response(status_code=401, headers={'WWW-Authenticate':'Basic realm="Tribo OS"'})
        elif credential_text:
            response = Response(access_text('https://' + host, password, fingerprint),
                                media_type='text/plain', headers={'Cache-Control':'no-store',
                                'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'})
        elif scope['method'] == 'POST' and headers.get(b'origin') != ('https://' + host).encode():
            response = Response(status_code=403)
        else:
            scope['tribo.remote'] = True
            await app(scope, receive, send)
            return
        await response(scope, receive, send)

    @app.post('/api/installer/remote/{action}')
    async def configure(action: str, request: Request, response: Response):
        nonlocal server, task, password, fingerprint, addresses
        if (Path('/etc/saci-desktop').exists() or not request.client or request.client.host != '127.0.0.1'
                or request.headers.get('host') != '127.0.0.1:8000'
                or request.headers.get('origin') != 'http://127.0.0.1:8000'
                or request.headers.get('x-tribo-local') != '1'):
            raise HTTPException(403)
        if action not in ('status','enable','disable'):
            raise HTTPException(404)
        if action == 'disable':
            password = ''
            if server:
                server.should_exit = True
                for connection in list(server.server_state.connections):
                    connection.shutdown()
            if task:
                await task
            server = task = None
        if action == 'enable' and not password:
            network = subprocess.check_output(['/sbin/ifconfig','-a'], text=True)
            addresses = [ip for ip in re.findall(r'\binet (\d+(?:\.\d+){3})', network)
                         if not ipaddress.ip_address(ip).is_loopback]
            if not addresses:
                raise HTTPException(409, 'IPv4 indisponível / No IPv4 address')
            sock = socket.socket()
            try:
                sock.bind(('0.0.0.0', PORT))
                with tempfile.TemporaryDirectory() as tmp:
                    key, cert = Path(tmp)/'key', Path(tmp)/'cert'
                    subprocess.run(['/usr/bin/openssl','req','-x509','-newkey','rsa:2048',
                                    '-nodes','-days','1','-subj','/CN=Tribo OS',
                                    '-addext','subjectAltName='+','.join('IP:'+ip for ip in addresses),
                                    '-keyout',str(key),'-out',str(cert)],check=True,capture_output=True)
                    fingerprint = hashlib.sha256(ssl.PEM_cert_to_DER_cert(cert.read_text())).hexdigest()
                    cfg = uvicorn.Config(gate, ssl_keyfile=str(key), ssl_certfile=str(cert),
                                         lifespan='off',ws='none',proxy_headers=False,access_log=False,
                                         timeout_graceful_shutdown=2)
                    cfg.load()
                server = Listener(cfg)
                password = secrets.token_urlsafe(16)
                task = asyncio.create_task(server.serve(sockets=[sock]))
            except (OSError, subprocess.SubprocessError) as error:
                sock.close()
                raise HTTPException(503, 'HTTPS indisponível / HTTPS unavailable') from error
        response.headers['Cache-Control'] = 'no-store'
        qr = qr_image(access_text(f'https://{addresses[0]}:{PORT}', password, fingerprint)) if password else None
        return {'qr':qr, 'enabled':bool(password), 'urls':[f'https://{ip}:{PORT}' for ip in addresses] if password else [],
                'login':'tribo', 'password':password, 'sha256':fingerprint if password else ''}
