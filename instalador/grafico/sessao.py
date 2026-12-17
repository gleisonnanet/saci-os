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


def _fit_kiosk_to_root():
    """Sem Window Manager no X11, o Firefox --kiosk pode abrir em 1280x972; garante tela cheia."""
    try:
        import ctypes
        x11 = ctypes.CDLL('/usr/local/lib/libX11.so')
        x11.XOpenDisplay.argtypes = [ctypes.c_char_p]
        x11.XOpenDisplay.restype = ctypes.c_void_p
        x11.XDefaultRootWindow.argtypes = [ctypes.c_void_p]
        x11.XDefaultRootWindow.restype = ctypes.c_ulong
        x11.XGetWindowAttributes.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_void_p]
        x11.XGetWindowAttributes.restype = ctypes.c_int
        x11.XQueryTree.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p]
        x11.XQueryTree.restype = ctypes.c_int
        x11.XMoveResizeWindow.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_int, ctypes.c_int, ctypes.c_uint, ctypes.c_uint]
        x11.XMoveResizeWindow.restype = ctypes.c_int
        x11.XGetTransientForHint.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_void_p]
        x11.XGetTransientForHint.restype = ctypes.c_int
        x11.XFree.argtypes = [ctypes.c_void_p]
        x11.XSync.argtypes = [ctypes.c_void_p, ctypes.c_int]
        x11.XCloseDisplay.argtypes = [ctypes.c_void_p]

        class XWindowAttributes(ctypes.Structure):
            _fields_ = [
                ('x', ctypes.c_int), ('y', ctypes.c_int),
                ('width', ctypes.c_int), ('height', ctypes.c_int),
                ('border_width', ctypes.c_int), ('depth', ctypes.c_int),
                ('visual', ctypes.c_void_p), ('root', ctypes.c_ulong),
                ('c_class', ctypes.c_int), ('bit_gravity', ctypes.c_int),
                ('win_gravity', ctypes.c_int), ('backing_store', ctypes.c_int),
                ('backing_planes', ctypes.c_ulong), ('backing_pixel', ctypes.c_ulong),
                ('save_under', ctypes.c_int), ('colormap', ctypes.c_ulong),
                ('map_installed', ctypes.c_int), ('map_state', ctypes.c_int),
                ('all_event_masks', ctypes.c_long), ('your_event_mask', ctypes.c_long),
                ('do_not_propagate_mask', ctypes.c_long), ('override_redirect', ctypes.c_int),
                ('screen', ctypes.c_void_p),
            ]

        disp_name = (os.environ.get('DISPLAY') or ':0').encode('ascii', 'ignore')
        dpy = x11.XOpenDisplay(disp_name)
        if not dpy:
            return
        try:
            root = x11.XDefaultRootWindow(dpy)
            ra = XWindowAttributes()
            if not x11.XGetWindowAttributes(dpy, root, ctypes.byref(ra)) or ra.width < 320 or ra.height < 240:
                return
            root_ret = ctypes.c_ulong()
            parent_ret = ctypes.c_ulong()
            children_ptr = ctypes.POINTER(ctypes.c_ulong)()
            nchildren = ctypes.c_uint()
            if x11.XQueryTree(dpy, root, ctypes.byref(root_ret), ctypes.byref(parent_ret), ctypes.byref(children_ptr), ctypes.byref(nchildren)):
                try:
                    for i in range(nchildren.value):
                        w = children_ptr[i]
                        wa = XWindowAttributes()
                        if x11.XGetWindowAttributes(dpy, w, ctypes.byref(wa)) and wa.map_state == 2 and wa.override_redirect == 0:
                            # Nunca redimensiona diálogos/popups GTK (ex.: seletor de cores <input type="color">)
                            transient = ctypes.c_ulong(0)
                            if x11.XGetTransientForHint(dpy, w, ctypes.byref(transient)) and transient.value != 0:
                                continue
                            if wa.width >= 960 and wa.height >= 540 and (wa.width != ra.width or wa.height != ra.height or wa.x != 0 or wa.y != 0):
                                x11.XMoveResizeWindow(dpy, w, 0, 0, ra.width, ra.height)
                finally:
                    if children_ptr:
                        x11.XFree(children_ptr)
            x11.XSync(dpy, 0)
        finally:
            x11.XCloseDisplay(dpy)
    except Exception:
        pass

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
    next_fit=0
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
            now_mono = time.monotonic()
            if now_mono >= next_fit:
                _fit_kiosk_to_root()
                next_fit = now_mono + 2.0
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
