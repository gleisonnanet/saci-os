"""Pin the FreeBSD graphical runtime to the build ABI, with offline packages.

The source catalog is downloaded from the official HTTPS quarterly repo.
Every archive is checked against the repo's BLAKE2b checksum and its length.
A lock file freezes the closure; subsequent builds verify and reuse the cache.
"""
import concurrent.futures as cf
import hashlib,json,re,sqlite3,subprocess,urllib.request
from pathlib import Path
ROOT=Path(__file__).resolve().parent
CACHE=ROOT/'cache/graphical'
PACKAGES=ROOT.parent/'instalador/pacotes-graficos'
LOCK=PACKAGES/'manifest.json'
REPO='https://pkg.freebsd.org/FreeBSD:15:amd64/quarterly/'
ALPHABET='ybndrfg8ejkmcpqxot1uwisza345h769'
def checksum(data):
    digest=hashlib.blake2b(data).digest()
    n=int.from_bytes(digest,'little')
    return '2$'+''.join(ALPHABET[(n>>i)&31] for i in range(0,len(digest)*8,5))
def valid(data,row):
    return len(data)==row['size'] and checksum(data)==row['sum']
def download(row):
    path=PACKAGES/row['file']
    if path.exists() and valid(path.read_bytes(),row):return
    if not re.fullmatch(r'All/Hashed/[A-Za-z0-9_.,+~$-]+\.pkg',row['path']):raise ValueError(row['path'])
    with urllib.request.urlopen(REPO+row['path'],timeout=90) as source:data=source.read(row['size']+1)
    if not valid(data,row):raise ValueError('Checksum inválido: '+row['name'])
    part=path.with_suffix('.part');part.write_bytes(data);part.replace(path)
    print(row['name'],flush=True)
def prepare():
    CACHE.mkdir(parents=True,exist_ok=True);PACKAGES.mkdir(parents=True,exist_ok=True)
    # nss já vem na ISO base (com certutil).
    default_roots=('py312-sqlalchemy20','py312-paramiko','tor','hunspell','xpra','py312-websockets','xorg-vfbserver','xf86-video-scfb','numlockx','xset','doas','sudo','code-server','clamav','llama-cpp','git-lite','npm-node22','yarn-node22')
    existing_lock=json.loads(LOCK.read_text()) if LOCK.exists() else {}
    roots=tuple(existing_lock.get('roots') or default_roots)
    resolved_set=set(existing_lock.get('resolved_roots',[]))
    if LOCK.exists() and set(roots)<=resolved_set and existing_lock.get('packages'):
        manifest=existing_lock;rows=manifest['packages']
    else:
        site=CACHE/'packagesite.pkg'
        if not site.exists():
            with urllib.request.urlopen(REPO+'packagesite.pkg',timeout=90) as src:site.write_bytes(src.read())
        baseline=CACHE/'baseline.sqlite'
        if not baseline.exists():
            src=ROOT.parent.parent/'freebsd-minimal/shared/iso-remaster-test/Saci-OS-Instalacao-CSS-Quiosque.iso'
            subprocess.run(['xorriso','-osirrox','on','-indev',str(src),'-extract','/var/db/pkg',str(CACHE/'pkg-db')],check=True)
            with sqlite3.connect(CACHE/'pkg-db/local.sqlite') as a,sqlite3.connect(baseline) as b:a.backup(b)
        with sqlite3.connect(baseline) as db:base=dict(db.execute('select name,version from packages'))
        index={}
        with subprocess.Popen(['tar','xOf',str(site),'packagesite.yaml'],stdout=subprocess.PIPE) as process:
            for line in process.stdout:
                item=json.loads(line);index[item['name']]=item
            if process.wait():raise ValueError('Catálogo inválido')
        rows=[];seen=set()
        def visit(name):
            if name in seen:return
            seen.add(name);item=index[name]
            if item['abi'] not in ('FreeBSD:15:amd64','FreeBSD:15:*','FreeBSD:*:*','*'):raise ValueError('ABI inesperada: '+name)
            if name in base:
                if base[name]!=item['version']:raise ValueError(f'Base incompatível: {name}: {base[name]} != {item["version"]}')
                return
            for dep in item.get('deps',{}):visit(dep)
            rows.append(dict(name=name,version=item['version'],file=name+'-'+item['version']+'.pkg',path=item['path'],size=item['pkgsize'],sum=item['sum']))
        for name in roots:visit(name)
        manifest={'repository':REPO,'abi':'FreeBSD:15:amd64','roots':list(roots),'resolved_roots':list(roots),'packages':rows}
    with cf.ThreadPoolExecutor(max_workers=8) as pool:list(pool.map(download,rows))
    if not LOCK.exists() or json.loads(LOCK.read_text())!=manifest:LOCK.write_text(json.dumps(manifest,indent=2)+'\n')
    print(f'{len(rows)} archives verified; {sum(r["size"] for r in rows)//1048576} MiB',flush=True)
    return rows
if __name__=='__main__':prepare()
