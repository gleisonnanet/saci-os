"""Google Fonts catalog and offline packages. Only server-selected URLs are fetched."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import tempfile
import threading
import time
from urllib.parse import quote_plus
from urllib.request import build_opener, HTTPRedirectHandler
from functools import lru_cache

CACHE = Path('/var/db/tribo-controls/google-fonts.json')
guard = threading.Lock()
downloads = threading.BoundedSemaphore(4)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def fetch(url, limit):
    if not url.startswith(('https://fonts.google.com/', 'https://fonts.googleapis.com/', 'https://fonts.gstatic.com/')):
        raise ValueError('host')
    with build_opener(NoRedirect).open(url, timeout=12) as response:
        data = response.read(limit+1)
    if not data or len(data)>limit:
        raise ValueError('size')
    return data


def decode(data):
    return json.loads(data.split(b'\n',1)[1] if data.startswith(b")]}'") else data)


def catalog():
    with guard:
        previous = {}
        if CACHE.exists():
            try:
                previous = json.loads(CACHE.read_text())
                if time.time()-CACHE.stat().st_mtime < 21600:
                    return previous, False
            except ValueError:
                pass
        try:
            raw = decode(fetch('https://fonts.google.com/metadata/fonts', 16000000))
            result = {}
            for item in raw['familyMetadataList']:
                name = item['family']
                if not item.get('isOpenSource') or not name or len(name)>120:
                    continue
                key = 'gf-'+hashlib.sha256(name.encode()).hexdigest()[:24]
                result[key] = dict(name=name, role='mono' if item['category']=='Monospace' else 'sans')
            if not result:
                raise ValueError('empty')
            CACHE.parent.mkdir(parents=True,exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=CACHE.parent,mode='w',delete=False) as out:
                json.dump(result,out)
            os.replace(out.name,CACHE)
            return result,False
        except (OSError,KeyError,ValueError):
            if previous:
                return previous,True
            raise


@lru_cache(maxsize=128)
def manifest(name):
    data = decode(fetch('https://fonts.google.com/download/list?family='+quote_plus(name), 4000000))['manifest']
    files = [ref for ref in data['fileRefs'] if ref['filename'].lower().endswith('.ttf')]
    def score(ref):
        filename = ref['filename'].lower()
        return ('italic' in filename, 'variablefont' not in filename, '-regular' not in filename, len(filename))
    license_file = next((f for f in data['files'] if f['filename'].lower().startswith(('ofl','license','ufl'))),None)
    if not license_file or not files or not license_file.get('contents'):
        raise ValueError('package')
    return min(files,key=score)['url'],license_file['contents']


def preview(name):
    with downloads:
        css=fetch('https://fonts.googleapis.com/css2?family='+quote_plus(name)+'&display=swap',1000000)
        urls=re.findall(rb'url\((https://fonts\.gstatic\.com/[^)]+)\)',css)
        if not urls:
            raise ValueError('preview')
        return fetch(urls[-1].decode(), 12000000)


def install(key,root):
    item = catalog()[0][key]
    target=root/key
    with guard:
        if target.is_dir():
            return json.loads((target/'family.json').read_text())
        url,license_text=manifest(item['name'])
        data=fetch(url, 40000000)
        if data[:4] not in (b'\x00\x01\x00\x00', b'OTTO'):
            raise ValueError('font')
        info=dict(item,size=len(data),sha256=hashlib.sha256(data).hexdigest())
        tmp=Path(tempfile.mkdtemp(dir=root))
        try:
            (tmp/'regular.ttf').write_bytes(data)
            (tmp/'LICENSE.txt').write_text(license_text)
            (tmp/'family.json').write_text(json.dumps(info))
            for path in tmp.iterdir():
                path.chmod(0o644)
            tmp.chmod(0o755)
            tmp.rename(target)
        finally:
            if tmp.exists():
                shutil.rmtree(tmp)
        return info
