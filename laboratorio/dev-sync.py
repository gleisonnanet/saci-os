"""Publica apenas os arquivos visíveis da interface na pasta 9p de desenvolvimento."""
import hashlib
import json
import fcntl
import os
from pathlib import Path
import shutil
import time
import sys

ROOT = Path(__file__).resolve().parents[1]
SHARE = ROOT.parent/'freebsd-minimal/apps/paje-dev'
TREES = {
    'terminal': ROOT/'instalador/grafico/terminal',
    'desktop': ROOT/'web/app/paje',
    'tokens': ROOT/'web/paje-ui/css',
}
EXCLUDED = {'__pycache__'}
TYPES = {'.html', '.css', '.js', '.mjs', '.svg', '.json', '.png', '.jpg', '.webp', '.woff2', '.sh', '.conf', '.ttf', '.wasm', '.map', '.txt', '.vrm'}

def publish(previous):
    current = {}
    for name, source in TREES.items():
        target = SHARE/name
        target.mkdir(parents=True, exist_ok=True)
        for f in source.rglob('*'):
            rel = f.relative_to(source)
            if any(p in EXCLUDED or p.startswith('.') for p in rel.parts):
                continue
            if not f.is_file() or f.is_symlink() or (f.suffix.lower() not in TYPES and not f.name.startswith('LICENSE')):
                continue
            key = (name, str(rel))
            info = f.stat()
            stamp = (info.st_mtime_ns, info.st_ctime_ns, info.st_size)
            current[key] = stamp
            out = target/rel
            if (previous.get(key) != stamp or not out.exists()) and (not out.exists() or f.read_bytes() != out.read_bytes()):
                out.parent.mkdir(parents=True, exist_ok=True)
                tmp = out.with_suffix(out.suffix+'.part')
                shutil.copyfile(f, tmp)
                os.replace(tmp, out)
    for name in TREES:
        for f in (SHARE/name).rglob('*'):
            if f.is_file() and f.name not in ('revision.json', 'revision.json.part') and (name, str(f.relative_to(SHARE/name))) not in current:
                f.unlink()
    for name in TREES:
        if any(k[0]==name and previous.get(k)!=v for k,v in current.items()) or any(k[0]==name for k in previous.keys()-current.keys()):
            digest = hashlib.sha256(repr(sorted((k,v) for k,v in current.items() if k[0]==name)).encode()).hexdigest()
            tmp=SHARE/name/'revision.json.part'
            tmp.write_text(json.dumps(digest))
            os.replace(tmp,SHARE/name/'revision.json')
    return current

if __name__=='__main__':
    SHARE.mkdir(parents=True, exist_ok=True)
    lock = (SHARE/'.sync.lock').open('w')
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        raise SystemExit('O sincronizador já está ativo.')
    previous={}
    if '--once' in sys.argv:
        publish(previous)
        raise SystemExit(0)
    while True:
        previous=publish(previous)
        time.sleep(.6)
