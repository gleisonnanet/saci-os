"""Private ASGI adapter for a registered app. No TCP listener."""
import asyncio
import base64
import importlib
import json
import os
from pathlib import Path
import socket
import sys
import traceback
import logging

from fastapi import APIRouter, FastAPI
from importlib.metadata import version


sock=socket.socket(fileno=int(sys.argv[1]))
stream=sock.makefile('rwb')
root=Path(sys.argv[2])


def send(value):
    stream.write(json.dumps(value).encode()+b'\n')
    stream.flush()


def load():
    logging.basicConfig(level=logging.INFO, format='[TriboApp] '+root.name+' %(asctime)s %(levelname)s %(name)s %(message)s')
    if (root/'backend'/'router.py').is_file():
        entry, attribute = 'backend.router', 'router'
        req_file = root/'backend'/'requirements.txt'
    else:
        manifest=json.loads((root/'paje.json').read_text())
        entry, attribute = manifest['modulo'].split(':')
        if not entry.startswith('servidor.') or not all(p.isidentifier() for p in entry.split('.')) or not attribute.isidentifier():
            raise ValueError('Entrada de módulo inválida no paje.json.')
        req_file = root/'requirements.txt'
    if req_file.is_file():
        from packaging.requirements import Requirement
        for line in req_file.read_text().splitlines():
            line=line.strip()
            if not line or line.startswith('#'):
                continue
            req=Requirement(line)
            if req.marker and not req.marker.evaluate():
                continue
            if req.url or req.extras or version(req.name) not in req.specifier:
                raise ValueError(f'Dependência incompatível: {req}')
    sys.path.insert(0,str(root))
    sys.pycache_prefix=f'/nonexistent/paje-{os.getpid()}'
    router=getattr(importlib.import_module(entry),attribute)
    if not isinstance(router,APIRouter):
        raise TypeError('O módulo precisa exportar um APIRouter.')
    app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
    if root.resolve() == Path(__file__).with_name("saci_files").resolve():
        from servidor.seletor import picker
        from servidor.etiquetas import router as etiquetas
        from servidor.miniaturas import router as miniaturas
        app.include_router(miniaturas)
        # Keep only one handler for each decorated Workspace operation.
        overrides = {(r.path, method) for r in etiquetas.routes for method in r.methods}
        router.routes[:] = [r for r in router.routes if not any(
            (r.path, method) in overrides for method in getattr(r, 'methods', ()))]
        app.include_router(etiquetas)
        from servidor.media import router as media
        app.include_router(picker)
        app.include_router(media)
    app.include_router(router)
    return app


async def invoke(app,req):
    body=base64.b64decode(req['body'])
    scope=dict(type='http',asgi={'version':'3.0','spec_version':'2.4'},http_version='1.1',
               scheme='http',method=req['method'],path=req['path'],root_path='',
               raw_path=req['path'].encode(),query_string=req['query'].encode(),
               headers=[(k.encode('latin1'),v.encode('latin1')) for k,v in req['headers']],
               client=('127.0.0.1',0),server=('localhost',80))
    output=bytearray()
    result={}
    delivered=False
    async def receive():
        nonlocal delivered
        if delivered:
            await asyncio.Future()
        delivered=True
        return {'type':'http.request','body':body,'more_body':False}
    async def emit(message):
        if message['type']=='http.response.start':
            result.update(status=message['status'],headers=[(k.decode('latin1'),v.decode('latin1')) for k,v in message['headers']])
        elif message['type']=='http.response.body':
            output.extend(message.get('body',b''))
            if len(output)>8*1024*1024:
                raise ValueError('Resposta excedeu 8 MiB.')
    try:
        await app(scope,receive,emit)
    finally:
        route = getattr(scope.get('route'), 'path', '<unmatched>')
        logging.info('%s %s %s %s',root.name, result.get('status',500),req['method'],route)
    result['body']=base64.b64encode(output).decode()
    return result


async def run():
    try:
        app=load()
        async with app.router.lifespan_context(app):
            send({'ready':True})
            while line:=await asyncio.to_thread(stream.readline):
                try:
                    send(await invoke(app,json.loads(line)))
                except Exception:
                    logging.exception('%s: erro no módulo',root.name)
                    body=json.dumps({'detail':'Falha interna no módulo do aplicativo.'}).encode()
                    send({'uncaught_exception':True,'status':500,'headers':[['content-type','application/json']],'body':base64.b64encode(body).decode()})
    except BaseException as exc:
        send({'error':f'{type(exc).__name__}: {exc}'[:250]})

asyncio.run(run())
