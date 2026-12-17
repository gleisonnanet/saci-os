"""Account-bound cursor positions. No screen capture, keystrokes or input injection."""
import asyncio
import json
import math
import os
from pathlib import Path
import socket
import time
from fastapi import WebSocket, WebSocketDisconnect

GATE = Path('/var/run/tribo-session-generation')
ACCOUNT = Path('/etc/saci-session-user')
ACTIVE = Path('/var/run/tribo-session-active')
ROOT = Path('/var/run/tribo-cursors')


def generation(name):
    try:
        if name and ACTIVE.exists() and ACCOUNT.read_text().strip() == name:
            return GATE.read_text().strip()
    except OSError:
        pass
    return None


def point(raw):
    if len(raw) > 96:
        return None
    try:
        xy = json.loads(raw)
    except (ValueError, RecursionError):
        return None
    if (type(xy) is list and len(xy)==2 and
        all(type(n) in (float,int) and 0 <= n <= 1 and math.isfinite(n) for n in xy)):
        return json.dumps(xy, separators=(',',':')).encode()
    return None


async def stream(ws, name, role, valid):
    session = generation(name)
    if not session or not valid():
        await ws.close(code=1008)
        return
    ROOT.mkdir(mode=0o700, exist_ok=True)
    if ROOT.is_symlink() or ROOT.stat().st_uid != os.geteuid() or ROOT.stat().st_mode & 0o077:
        await ws.close(code=1008)
        return
    own = ROOT / (role if role=='local' else 'remote-'+os.urandom(8).hex())
    other = ROOT / ('remote' if role=='local' else 'local')
    loop = asyncio.get_running_loop()
    with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as sock:
        sock.setblocking(False)
        try:
            sock.bind(str(own))
        except OSError:
            await ws.close(code=1013)
            return
        async def receive():
            last = 0
            while True:
                raw = await ws.receive_text()
                now = time.monotonic()
                if now-last < .014:
                    continue
                last = now
                data = point(raw)
                if data and valid() and generation(name)==session:
                    targets=ROOT.glob('remote-*') if role=='local' else (other,)
                    for target in targets:
                        try:
                            sock.sendto(session.encode()+b' '+data,str(target))
                        except (FileNotFoundError, ConnectionRefusedError, BlockingIOError):
                            pass
        async def send():
            while True:
                data = await loop.sock_recv(sock, 200)
                stamp, _, xy = data.partition(b' ')
                if stamp == session.encode() and generation(name)==session and valid() and point(xy):
                    await ws.send_text(xy.decode())
        async def watch():
            while valid() and generation(name)==session:
                await asyncio.sleep(.4)
        tasks = []
        try:
            await ws.accept()
            tasks = [asyncio.create_task(f()) for f in (receive,send,watch)]
            await asyncio.wait(tasks,return_when=asyncio.FIRST_COMPLETED)
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks,return_exceptions=True)
            own.unlink(missing_ok=True)
            try:
                await ws.close()
            except (RuntimeError, WebSocketDisconnect):
                pass


def cleanup(role):
    if ROOT.is_dir() and not ROOT.is_symlink() and ROOT.stat().st_uid == os.geteuid():
        (ROOT / role).unlink(missing_ok=True)
        if role=='remote':
            for path in ROOT.glob('remote-*'):
                path.unlink(missing_ok=True)


def local_cursor(app, authorized):
    cleanup('local')
    @app.websocket('/api/tribo/cursor')
    async def cursor(ws: WebSocket):
        if (ws.client.host != '127.0.0.1' or ws.headers.get('origin') != 'http://127.0.0.1:8000'
                or not authorized(ws)):
            await ws.close(code=1008)
            return
        await stream(ws,ACCOUNT.read_text().strip(),'local',lambda: authorized(ws))
