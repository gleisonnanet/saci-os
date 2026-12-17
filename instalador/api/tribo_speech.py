"""Workers use private Unix socket pairs, never a listening network port."""
import atexit
import json
import pwd
import socket
import subprocess
import threading
from pathlib import Path

from fastapi import HTTPException

ROOT = Path('/home/tribo/ai/voice')


def read(sock,n):
    out = bytearray()
    while len(out)<n:
        chunk = sock.recv(n-len(out))
        if not chunk:
            raise EOFError
        out.extend(chunk)
    return bytes(out)


class Worker:
    def __init__(self,name):
        self.name = name
        self.lock = threading.Lock()
        self.proc = self.sock = None

    def ready(self):
        return self.proc is not None and self.proc.poll() is None and self.sock is not None

    def stop(self):
        if self.sock:
            self.sock.close()
            self.sock = None
        if self.proc and self.proc.poll() is None:
            self.proc.kill()
            self.proc.wait()

    def load(self):
        if self.ready():
            return
        self.stop()
        user = pwd.getpwnam('triboai')
        parent,child = socket.socketpair()
        parent.settimeout(120)
        with child:
            fd = child.fileno()
            self.proc = subprocess.Popen(['/usr/local/bin/python3.12','-I','-B',
                str(Path(__file__).with_name('tribo_speech_worker.py').resolve()),self.name,str(fd)],
                pass_fds=(fd,),cwd=ROOT,user=user.pw_uid,group=user.pw_gid,extra_groups=[],
                env={'PATH':'/usr/local/bin:/usr/bin:/bin','LANG':'en_US.UTF-8',
                     'OPENBLAS_NUM_THREADS':'1','OMP_NUM_THREADS':'3'})
        if read(parent,1)!=b'R':
            raise EOFError
        self.sock = parent

    def request(self,text,language,speed=1):
        with self.lock:
            try:
                self.load()
                self.sock.sendall(json.dumps([text,language,speed]).encode()+b'\n')
                if read(self.sock,1)!=b'Y':
                    raise HTTPException(422,'O motor não conseguiu processar a entrada.')
                size = int.from_bytes(read(self.sock,4),'big')
                if size>16000000:
                    raise EOFError
                return read(self.sock,size)
            except (OSError,EOFError,KeyError):
                self.stop()
                raise HTTPException(503,'Motor de voz indisponível')


engines = {name:Worker(name) for name in ('piper','vox','kokoro','libra')}


warm_state = {k:'pending' for k in ('piper','vox','vad','kokoro','libra','qwen')}


def warmup():
    """Run real inference in the background without opening any audio devices."""
    import base64
    import time
    from tribo_ai import Turn, stream_voice
    from tribo_voice import pcm, SpeechSegmenter, tuning

    def prime(name, task):
        warm_state[name] = 'warming'
        try:
            result = task()
            if not result:
                raise ValueError('empty warmup')
            warm_state[name] = 'ready'
            return result
        except Exception as exc:
            warm_state[name] = 'failed'
            print('Warmup',name,type(exc).__name__,flush=True)

    def prime_llm():
        for _ in range(10):
            try:
                packets = [json.loads(event) for event in stream_voice(Turn(text='Olá.'),priming=True)]
                if any(x.get('text') for x in packets) and packets[-1].get('done'):
                    return True
            except OSError:
                pass
            time.sleep(1)
        return False

    sample = prime('piper',lambda: engines['piper'].request('Bom dia, tudo bem?', 'pt'))
    if sample:
        def segment():
            vad = SpeechSegmenter(tuning)
            events = vad.feed(pcm(sample)+bytes(32000))
            return next(e['pcm'] for e in events if e['type']=='end')
        data = prime('vad',segment)
        if data:
            def prime_vox():
                for offset in range(0,len(data),3200):
                    packet = dict(id='boot',pcm=base64.b64encode(data[offset:offset+3200]).decode(),
                                  final=offset+3200>=len(data))
                    result = engines['vox'].request(packet,'pt')
                return result
            prime('vox',prime_vox)
    for name in ('vad','vox'):
        if warm_state[name]=='pending':
            warm_state[name]='failed'
    prime('qwen',prime_llm)
    for name in ('kokoro','libra'):
        prime(name,lambda: engines[name].request('Olá.', 'pt'))


@atexit.register
def stop():
    for worker in engines.values():
        worker.stop()
