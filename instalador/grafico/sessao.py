"""Mantém a ponte local independente do processo que exibe o desktop."""
import json
from contextlib import contextmanager
import select
import os
from pathlib import Path
import secrets
import signal
import socket
import subprocess
import sys
import tempfile
import time

from session_policy import SessionPolicy

def supervise(command, directory, listener):
    port=listener.getsockname()[1]
    token=secrets.token_hex(32)
    url=command[-1]+f'#paje-local={port}.{token}'
    from urllib.parse import urlencode
    url='http://127.0.0.1:8000/login/start.html#'+urlencode({'grant':os.environ.pop('TRIBO_SESSION_GRANT'), 'next':url})
    bootstrap=Path(directory,'inicio.html')
    bootstrap.write_text('<meta charset="utf-8"><script>location.replace('+json.dumps(url)+')</script>')
    env=dict(os.environ,PAJE_TOKEN=token,PAJE_FD=str(listener.fileno()),PAJE_RUNTIME=directory)
    policy = SessionPolicy()
    policy.apply(initial=True)
    kiosk=subprocess.Popen([*command[:-1],bootstrap.as_uri()])
    def finish(signum,frame):
        if kiosk.poll() is None:
            kiosk.terminate()
    signal.signal(signal.SIGTERM,finish)
    bridge=None
    next_start=0
    try:
        while kiosk.poll() is None:
            if Path('/var/run/tribo-switch-request').exists():
                kiosk.terminate()
                try:
                    kiosk.wait(timeout=8)
                except subprocess.TimeoutExpired:
                    kiosk.kill()
                    kiosk.wait()
                break
            policy.apply()
            if (bridge is None or bridge.poll() is not None) and time.monotonic()>=next_start:
                try:
                    bridge=subprocess.Popen([sys.executable,str(Path(__file__).with_name('ponte.py'))],
                                            pass_fds=(listener.fileno(),),env=env)
                except OSError as exc:
                    print('Ponte gráfica:',exc,file=sys.stderr)
                next_start=time.monotonic()+3
            try:kiosk.wait(timeout=.5)
            except subprocess.TimeoutExpired:pass
        return kiosk.returncode
    finally:
        if bridge and bridge.poll() is None:
            bridge.terminate()
            try:bridge.wait(timeout=12)
            except subprocess.TimeoutExpired:
                bridge.kill()
                bridge.wait()

@contextmanager
def session_services():
    # Run only the message bus and the sound server under the active account.
    env = os.environ.copy()
    env.pop('TRIBO_SESSION_GRANT', None)
    children = []
    try:
        if not env.get('DBUS_SESSION_BUS_ADDRESS'):
            bus = subprocess.Popen(['/usr/local/bin/dbus-daemon','--session','--nofork','--print-address=1'],
                                   stdout=subprocess.PIPE,env=env)
            children.append(bus)
            if select.select([bus.stdout], [], [], 4)[0]:
                address = bus.stdout.readline().decode().strip()
                if address:
                    env['DBUS_SESSION_BUS_ADDRESS'] = os.environ['DBUS_SESSION_BUS_ADDRESS'] = address
        if (Path('/usr/local/bin/pulseaudio').is_file() and
                subprocess.run(['/usr/local/bin/pulseaudio','--check'],env=env,
                               stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode != 0):
            audio = subprocess.Popen(['/usr/local/bin/pulseaudio','--daemonize=no','--exit-idle-time=-1',
                                      '--log-target=syslog'],env=env)
            children.append(audio)
    except OSError as exc:
        print('Falha ao iniciar serviço de sessão:',exc,file=sys.stderr)
    try:
        yield
    finally:
        for proc in reversed(children):
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()


def main():
    if os.geteuid()==0:
        raise SystemExit('O quiosque exige uma conta de usuário.')
    command=sys.argv[1:]
    try:
        with tempfile.TemporaryDirectory(prefix='paje-local-') as directory,socket.socket() as listener:
            listener.bind(('127.0.0.1',0))
            listener.listen()
            with session_services():
                return supervise(command,directory,listener)
    except OSError as exc:
        print('Falha ao iniciar sessão:',exc,file=sys.stderr)
        return 1

if __name__=='__main__':
    sys.exit(main())
