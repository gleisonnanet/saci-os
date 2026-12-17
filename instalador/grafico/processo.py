"""Supervisor FreeBSD de uma única instância Xpra e de seus descendentes."""
import ctypes
import os
import select
import signal
import subprocess
import sys

# sys/sys/procctl.h: P_PID, PROC_REAP_ACQUIRE e PROC_REAP_KILL.
class ReaperKill(ctypes.Structure):
    _fields_ = [('sig',ctypes.c_int),('flags',ctypes.c_uint),('subtree',ctypes.c_int),
                ('killed',ctypes.c_uint),('failed',ctypes.c_int),('padding',ctypes.c_uint*15)]


def main():
    if os.geteuid()==0 or not sys.platform.startswith('freebsd'):
        return 1
    procctl=ctypes.CDLL(None,use_errno=True).procctl
    procctl.argtypes=(ctypes.c_int,ctypes.c_int64,ctypes.c_int,ctypes.c_void_p)
    if procctl(0,os.getpid(),2,None)!=0:
        raise OSError(ctypes.get_errno(),'Não foi possível isolar os processos do aplicativo.')
    stopping=False
    def stop(signum,frame):
        nonlocal stopping
        stopping=True
    signal.signal(signal.SIGTERM,stop)
    child=subprocess.Popen(sys.argv[1:],stdin=subprocess.DEVNULL)
    try:
        while child.poll() is None and not stopping:
            if select.select([sys.stdin],[],[],.25)[0] and not os.read(0,1):
                break  # A ponte fechou ou terminou inesperadamente.
        if child.poll() is None:
            child.terminate()
            try:child.wait(3)
            except subprocess.TimeoutExpired:pass
    finally:
        # Inclui o Xvfb e os subprocessos do Firefox que criaram outra sessão.
        request=ReaperKill(sig=signal.SIGKILL)
        if procctl(0,os.getpid(),6,ctypes.byref(request))!=0:
            import errno
            if ctypes.get_errno()!=errno.ESRCH:raise OSError(ctypes.get_errno(),'Falha ao encerrar a sessão gráfica.')
        child.wait()
    return child.returncode


if __name__=='__main__':
    sys.exit(main())
