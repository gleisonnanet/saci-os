"""Teste local da API de módulos, com registro e aplicativos temporários."""
from pathlib import Path
import runpy
import shutil
import tempfile
from fastapi.testclient import TestClient

lab = Path(__file__).resolve().parent
preview = runpy.run_path(str(lab/'preview-loja.py'))
import webapps

origin = 'http://127.0.0.1:8765'
headers = {'Origin': origin}
with tempfile.TemporaryDirectory() as tmp, TestClient(preview['api'], base_url=origin) as client:
    webapps.SHARE = Path(tmp)/'share'
    webapps.INSTALLED = Path(tmp)/'installed'
    for name, action in [('estavel','instalar'), ('editavel','vincular')]:
        shutil.copytree(lab/'modelo-app', webapps.SHARE/'app'/name)
        assert client.get(f'/api/apps/{name}/api/exemplo').status_code == 404
        client.post(f'/api/loja/apps/{name}/{action}', headers=headers).raise_for_status()
        assert client.get(f'/api/loja/apps/{name}/modulo').json()['estado'] == 'pendente'

    module = webapps.SHARE/'app/editavel/servidor/modulos/teste.py'
    module.write_text('import biblioteca_ausente_no_teste')
    for _ in range(2):
        assert client.get('/api/apps/editavel/api/exemplo').status_code == 503
    assert client.get('/api/loja/apps/editavel/modulo').json()['estado'] == 'falho'
    client.get('/api/apps/estavel/api/exemplo').raise_for_status()
    client.get('/api/loja').raise_for_status()
    module.write_text("from fastapi import APIRouter\nrouter=APIRouter()\n"
                      "@router.post('/novo')\ndef novo(body:dict): return body\n")
    assert client.post('/api/apps/editavel/novo', json={'valor':12}).json() == {'valor':12}
    client.post('/api/loja/apps/editavel/remover', headers=headers).raise_for_status()
    assert client.get('/api/apps/editavel/novo').status_code == 404
print('Registro, isolamento, recuperação, atualização de rotas e remoção confirmados.')
