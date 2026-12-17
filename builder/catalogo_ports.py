"""Atualiza o catálogo visual para a mesma ABI usada pela edição Saci."""
import argparse
from collections import defaultdict
from contextlib import contextmanager
import gzip
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import tarfile
import tempfile
from urllib.parse import quote
from urllib.request import urlopen
import shutil
import yaml
from arte_ports import enrich

REPO = 'https://pkg.freebsd.org/FreeBSD:15:amd64/quarterly/'
ART = 'https://deb.debian.org/debian/dists/trixie/main/dep11/'
OUTPUT = Path(__file__).resolve().parents[1]/'instalador/ports.sqlite'
SAFE = re.compile(r'[a-zA-Z0-9][a-zA-Z0-9_.+-]{0,180}')

@contextmanager
def member(archive, name):
    with subprocess.Popen(['tar','xOf',str(archive),name], stdout=subprocess.PIPE) as p:
        yield p.stdout
        if p.wait():
            raise ValueError(f'Arquivo inválido: {archive}')

def desktop_files(archive):
    apps = defaultdict(list)
    with member(archive,'files') as lines:
        directory = b''
        ids = set()
        for i,line in enumerate(lines):
            if line == b'\n':
                break
            length, suffix = line.rstrip(b'\n').split(b' ',1)
            directory = directory[:int(length)]+suffix
            if directory == b'/usr/local/share/applications':
                ids.add(i)
        package = None
        applications = False
        for line in lines:
            line = line.rstrip(b'\n')
            if not line:
                package = None
                applications = False
            elif package is None:
                package = line.split(b' ',1)[0].decode()
            elif line.startswith(b'>') and line[1:].isdigit():
                applications = int(line[1:]) in ids
            elif applications and line.endswith(b'.desktop'):
                name = line.decode(errors='replace')
                if SAFE.fullmatch(name):
                    apps[package].append(name)
    return apps

def localized(field):
    return next((field[k] for k in ('pt-BR','pt','C','en') if field.get(k)), '') if isinstance(field,dict) else ''

def generate(cache):
    for name,url in [('files.pkg',REPO),('packagesite.pkg',REPO),('Components-amd64.yml.gz',ART),('icons-64x64.tar.gz',ART)]:
        target=cache/name
        if not target.exists():
            with urlopen(url+name,timeout=90) as src, tempfile.NamedTemporaryFile(dir=cache,delete=False) as tmp:
                shutil.copyfileobj(src,tmp)
            os.replace(tmp.name,target)
    launchers=desktop_files(cache/'files.pkg')
    # xcalc publica um binário X, mesmo nas versões sem Desktop Entry.
    launchers.setdefault('xcalc',[])
    metadata={}
    with gzip.open(cache/'Components-amd64.yml.gz') as f:
        for item in yaml.load_all(f, Loader=yaml.CSafeLoader):
            if not item or item.get('Type')!='desktop-application':
                continue
            for launcher in (item.get('Launchable') or {}).get('desktop-id',[]):
                metadata[launcher]=item
    with tarfile.open(cache/'icons-64x64.tar.gz') as tar:
        icons={Path(m.name).name:tar.extractfile(m).read() for m in tar if m.isfile() and m.size<=160000}
    with tempfile.NamedTemporaryFile(dir=OUTPUT.parent,delete=False) as f:
        tmp=Path(f.name)
    try:
        with sqlite3.connect(tmp) as db, member(cache/'packagesite.pkg','packagesite.yaml') as lines:
            db.execute('CREATE TABLE app (id TEXT PRIMARY KEY,name TEXT,origin TEXT,version TEXT,summary TEXT,description TEXT,category TEXT,license TEXT,website TEXT,download INTEGER,installed_size INTEGER,desktop TEXT,icon BLOB,screen TEXT,caption TEXT)')
            for line in lines:
                row=json.loads(line); pkg=row['name']
                if pkg not in launchers or not SAFE.fullmatch(pkg):
                    continue
                candidates=sorted(launchers[pkg],key=lambda x:(x not in metadata, x.lower()!=pkg.lower()+'.desktop',len(x),x))
                launcher=next(iter(candidates),'')
                art=metadata.get(launcher) or {}
                image=next((icons.get(i['name']) for i in (art.get('Icon') or {}).get('cached',[]) if i['name'] in icons),None)
                if image is None:
                    for candidate in (pkg+'_'+pkg+'.png',pkg+'_'+launcher.removesuffix('.desktop')+'.png'):
                        if candidate in icons:
                            image=icons[candidate]
                            break
                screens=art.get('Screenshots') or []
                shot=next((s for s in screens if s.get('default')),next(iter(screens),{}))
                variants=sorted(shot.get('thumbnails') or [],key=lambda x:abs(x.get('width',0)-650))
                url=(next(iter(variants),{}) or shot.get('source-image') or {}).get('url','')
                screen='https://appstream.debian.org/media/trixie/'+quote(url,safe='/') if url and re.fullmatch(r'[A-Za-z0-9._/@+-]+',url) and '..' not in url else ''
                licenses=(' '+row.get('licenselogic','')+' ').join(row.get('licenses',[]))
                db.execute('INSERT INTO app VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',(pkg,localized(art.get('Name')) or pkg,row['origin'],row['version'],localized(art.get('Summary')) or row['comment'],row.get('desc') or row['comment'],row['origin'].split('/')[0],licenses,row.get('www',''),row.get('pkgsize'),row.get('flatsize'),launcher,image,screen,localized(shot.get('caption'))))
            enrich(db)
            db.execute('CREATE INDEX by_name ON app(name COLLATE NOCASE,id)')
            print(db.execute("SELECT count(*),count(icon),count(preview) FROM app").fetchone(),flush=True)
        tmp.chmod(0o644);os.replace(tmp,OUTPUT)
    finally:
        tmp.unlink(missing_ok=True)

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--cache',type=Path)
    path=args.parse_args().cache
    if path:
        path.mkdir(exist_ok=True,parents=True);generate(path)
    else:
        with tempfile.TemporaryDirectory() as d:generate(Path(d))
