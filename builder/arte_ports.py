"""Armazena prévias reais em WebP. Fontes com hashes expirados são resolvidas no mesmo app."""
import concurrent.futures
import io
from pathlib import Path
import re
import sqlite3
from urllib.parse import unquote
import requests
from PIL import Image

LOCAL=Path(__file__).with_name('imagens-ports')
BASE='https://appstream.debian.org/media/trixie/'

def read_image(url):
    with requests.get(url,timeout=(4,8),stream=True) as response:
        response.raise_for_status()
        if not response.headers.get('Content-Type','').startswith('image/'):
            raise ValueError('Resposta sem imagem.')
        data=io.BytesIO()
        for chunk in response.iter_content(65536):
            data.write(chunk)
            if data.tell()>3500000:raise ValueError('Imagem muito grande.')
        data.seek(0)
        with Image.open(data) as im:
            if im.width*im.height>16_000_000:raise ValueError('Imagem muito grande.')
            im.thumbnail((680,480))
            out=io.BytesIO();im.convert('RGB').save(out,format='WEBP',quality=76);return out.getvalue()

def resolve(row):
    pkg,url=row
    try:
        try:return pkg,url,read_image(url)
        except requests.HTTPError as err:
            if err.response.status_code!=404:raise
        # O DEP-11 da distribuição pode ter sido publicado antes de uma nova revisão da mídia.
        base,filename=url.rsplit('/screenshots/',1)
        parent=base.rsplit('/',1)[0]+'/'
        if not parent.startswith(BASE):raise ValueError('Origem inválida.')
        listing=requests.get(parent,timeout=8);listing.raise_for_status()
        for digest in re.findall(r'href="([a-f0-9]{32})/"',listing.text)[:2]:
            gallery=parent+digest+'/screenshots/'
            candidates=requests.get(gallery,timeout=8);candidates.raise_for_status()
            names=re.findall(r'href="(image-[0-9]+_([0-9]+)x[0-9]+[^"/]*\.(?:png|webp|jpg))"',candidates.text)
            if names:
                name,_=min(names,key=lambda n:(not n[0].startswith('image-1_'),abs(int(n[1])-624)))
                current=gallery+unquote(name)
                return pkg,current,read_image(current)
    except (OSError, ValueError,requests.RequestException):pass
    return pkg,'',None

def enrich(db):
    db.execute('ALTER TABLE app ADD COLUMN preview BLOB')
    rows=db.execute("SELECT id,screen FROM app WHERE screen!=''").fetchall()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for pkg,url,data in pool.map(resolve,rows):
            db.execute('UPDATE app SET screen=?,preview=? WHERE id=?',(url,data,pkg))
    for key,title in [('firefox','Firefox'),('xcalc','XCalc')]:
        db.execute('UPDATE app SET name=?,icon=?,preview=?,caption=?,screen=? WHERE id=?',
                   (title,(LOCAL/(key+'.png')).read_bytes(),(LOCAL/(key+'.webp')).read_bytes(),
                    'Aplicativo em uma sessão local do Pajé.','',key))
