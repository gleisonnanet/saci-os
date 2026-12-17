"""Build an offline catalog. Never mix quarterly kernel modules with another ABI."""
import concurrent.futures
from video_ids import supported
import json
import re
import sqlite3
import subprocess
import urllib.request
from pathlib import Path
from runpy import run_path

base = Path(__file__).resolve().parent
cache = base/'cache/graphical'
output = base.parent/'instalador/pacotes-video'
output.mkdir(exist_ok=True)
lock = output/'manifest.json'
checksum = run_path(str(base/'preparar-renderizacao.py'))['checksum']
repo = 'https://pkg.freebsd.org/FreeBSD:15:amd64/'
kernel = '1502000'


def catalog(file, channel):
    path = cache/file
    if not path.exists():
        with urllib.request.urlopen(repo+channel+'/packagesite.pkg', timeout=60) as src:
            path.write_bytes(src.read())
    rows = {}
    with subprocess.Popen(['tar','xOf',path,'packagesite.yaml'],stdout=subprocess.PIPE) as proc:
        for line in proc.stdout:
            item = json.loads(line)
            rows[item['name']] = item
        if proc.wait():
            raise ValueError('Invalid video repository')
    return rows


def plan():
    channel = 'kmods_quarterly_2'
    modules = catalog('kmods-15.2.pkg',channel)
    programs = catalog('gpu-latest.pkg','latest')
    with sqlite3.connect(cache/'baseline.sqlite') as db:
        present = dict(db.execute('select name,version from packages'))
    for item in json.loads((output.parent/'pacotes-graficos/manifest.json').read_text())['packages']:
        present[item['name']] = item['version']
    rows = {}
    def visit(name):
        if name in rows or name in present:
            return
        origin = channel if name in modules else 'latest'
        item = modules[name] if name in modules else programs[name]
        if 'kmod' in name and (name not in modules or item['annotations']['FreeBSD_version']!=kernel):
            raise ValueError('Kernel mismatch: '+name)
        for dep in item.get('deps',{}):
            visit(dep)
        rows[name] = dict(version=item['version'],channel=origin,path=item['path'],
                          size=item['pkgsize'],sum=item['sum'],deps=list(item.get('deps',{})))
    visit('drm-612-kmod')
    for name in modules:
        if name.startswith('gpu-firmware-'):
            visit(name)
    if programs['nvidia-driver']['version'].split('_')[0] == modules['nvidia-kmod']['version'].split('.'+kernel)[0]:
        visit('nvidia-driver')
    for name in ('xf86-video-vmware','xf86-video-qxl'):
        visit(name)
    return dict(kernel=kernel,packages=rows)


def download(pair):
    name, row = pair
    if not re.fullmatch(r'[a-zA-Z0-9_.+-]+',name) or not re.fullmatch(r'All/Hashed/[a-zA-Z0-9_.,+$~-]+\.pkg',row['path']):
        raise ValueError(name)
    target = output/(name+'.pkg')
    def valid(data):
        return len(data)==row['size'] and checksum(data)==row['sum']
    if target.exists() and valid(target.read_bytes()):
        return
    for attempt in range(3):
        try:
            with urllib.request.urlopen(repo+row['channel']+'/'+row['path'], timeout=90) as src:
                data = src.read(row['size']+1)
            if not valid(data):
                raise ValueError('Invalid package '+name)
            target.write_bytes(data)
            return
        except OSError:
            if attempt==2:
                raise RuntimeError(name)


if __name__=='__main__':
    result = json.loads(lock.read_text()) if lock.exists() else plan()
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(download,result['packages'].items()))
    if 'pci' not in result:
        result['pci'] = supported(output/'drm-612-kmod.pkg')
        if 'nvidia-driver' in result['packages']:
            data = subprocess.check_output(['tar','xOf',output/'nvidia-driver.pkg',
                '/usr/local/share/doc/NVIDIA_GLX-1.0/supported-gpus/supported-gpus.json'],stderr=subprocess.DEVNULL)
            chips = json.loads(data)['chips']
            result['pci']['nvidia-modeset'] = sorted({c['devid'][2:].lower() for c in chips
                if not c.get('legacybranch') and not c.get('subdevid')})
        lock.write_text(json.dumps(result,indent=2)+'\n')
    print(len(result['packages']),'pacotes de vídeo verificados para',kernel)
