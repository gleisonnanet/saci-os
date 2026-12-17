"""Prévia local do Pajé. Instala somente cópias de aplicativos web no cache da prévia."""
from pathlib import Path
import json
import os
import sys
import threading

import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'instalador/api'))
import webapps
from ports_catalog import router as ports_router
from store import GRAPHICAL, graphical_items

webapps.SHARE = ROOT.parent / 'freebsd-minimal/apps'
webapps.INSTALLED = Path(os.environ.get('XDG_CACHE_HOME', Path.home()/'.cache'))/'saci/preview-loja/apps'
webapps.INSTALLED.mkdir(parents=True, exist_ok=True)
webapps.git_catalog.WORKTREE = ROOT.parent/'saci-catalogo'
ui = ROOT/'web'
api = FastAPI(docs_url=None, redoc_url=None)
api.add_middleware(TrustedHostMiddleware, allowed_hosts=['127.0.0.1'])


def preview_only(request):
    if request.method == 'POST' and request.headers.get('origin') != 'http://127.0.0.1:8765':
        raise HTTPException(403)


webapps.check_local = preview_only
api.include_router(webapps.router)
api.include_router(ports_router)

@api.get('/api/loja/nativos')
def graphical():
    return [dict(id=key,nome=name,descricao=description,pacote=package,instalado=False)
            for key,(name,description,package,_) in GRAPHICAL.items()]



@api.get('/api/loja')
def components():
    catalog=json.loads((ROOT/'instalador/api/catalogo.json').read_text())
    catalog['componentes'].extend(graphical_items())
    return {'previa': True, 'catalogo': catalog,
            'estado': {'mensagem':'Prévia no Linux. A instalação de componentes requer o FreeBSD.'},
            'pacotes_instalados': []}


import domain_modules
domain_modules.attach(api,'http://127.0.0.1:8766')
api.mount('/', StaticFiles(directory=ui, html=True))
media = FastAPI(docs_url=None, redoc_url=None)
media.mount('/live/app', webapps.WebFiles(directory=webapps.SHARE/'app'))
media.mount('/app', webapps.WebFiles(directory=webapps.INSTALLED))
media.mount('/shell', StaticFiles(directory=ui/'app/paje/css'))
for name in ['paje-ui', 'paje-branding']:
    for prefix in ['', '/live']:
        media.mount(prefix+'/'+name, StaticFiles(directory=ui/name))

if __name__ == '__main__':
    threading.Thread(target=uvicorn.run, args=(media,), kwargs={'host':'127.0.0.1','port':8766}, daemon=True).start()
    uvicorn.run(api, host='127.0.0.1', port=8765)
