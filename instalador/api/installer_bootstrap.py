"""Serve the signed installer interface for the lifetime of the live session."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from threading import Lock

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse

import git_catalog
from tribo_registry import validate

router = APIRouter()
ASSETS = {'index.html', 'app.js', 'style.css', 'timezones-data.js', 'monitor.js',
          'tribo-mark.svg', 'world-map.svg'}
INSTALLER_ID = 'tribo-os--15c52f795abc431d8308f307efd51053'
INSTALLER_REPO = 'tribo-os/instalador'
LIVE_MARKER = Path('/etc/saci-desktop')
BOOTSTRAP = Path(__file__).resolve().parent / 'ui/installer-bootstrap.html'
lock = Lock()
release = None


def signed_release(root):
    revision = git_catalog.registry_revision()
    key = git_catalog.read_index(git_catalog.open_source('tribo-os.pem', revision))
    if hashlib.sha256(key).hexdigest() != json.loads(git_catalog.SOURCE.read_text())['key_sha256']:
        raise ValueError('Chave oficial divergente.')
    manifest = git_catalog.read_index(git_catalog.open_source('instalador.json', revision))
    signature = git_catalog.read_index(git_catalog.open_source('instalador.sig', revision))
    key_path, sig_path = root / 'tribo-os.pem', root / 'instalador.sig'
    key_path.write_bytes(key)
    sig_path.write_bytes(signature)
    result = subprocess.run(['/usr/bin/openssl', 'dgst', '-sha256', '-verify', str(key_path),
                             '-signature', str(sig_path)], input=manifest, capture_output=True, timeout=15)
    if result.returncode:
        raise ValueError('Assinatura do assistente inválida.')
    entry = validate(json.loads(manifest) | {'publicador': 'tribo-os'})
    if (entry['id'] != INSTALLER_ID or entry['repositorio'] != INSTALLER_REPO
            or not re.fullmatch('[a-f0-9]{40}', entry['commit'])
            or not re.fullmatch('[a-f0-9]{64}', entry['sha256'])):
        raise ValueError('Origem do assistente inválida.')
    return entry


@router.post('/api/installer/bootstrap')
def prepare_wizard(request: Request):
    global release
    if (LIVE_MARKER.exists() or not request.client or request.client.host != '127.0.0.1'
            or request.headers.get('host') != '127.0.0.1:8000'
            or request.headers.get('origin') != 'http://127.0.0.1:8000'):
        raise HTTPException(403)
    with lock:
        if release is not None:
            return {'ready': True}
        stage = TemporaryDirectory(prefix='tribo-assistente-')
        try:
            root = Path(stage.name)
            entry = signed_release(root)
            package = root / 'wizard'
            package.mkdir()
            git_catalog.unpack(INSTALLER_ID, entry, package)
            if not all((package / asset).is_file() for asset in ASSETS):
                raise ValueError('Pacote do assistente incompleto.')
        except (HTTPException, OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError) as error:
            stage.cleanup()
            detail = error.detail if isinstance(error, HTTPException) else str(error)
            raise HTTPException(503, detail) from error
        release = stage
    return {'ready': True}


def wizard_asset(path):
    if LIVE_MARKER.exists():
        return None
    asset = 'index.html' if path in ('', '.') else path
    if asset not in ASSETS:
        return None
    headers = {'Cache-Control': 'no-store'}
    if release is not None:
        return FileResponse(Path(release.name) / 'wizard' / asset, headers=headers)
    if asset == 'index.html':
        return FileResponse(BOOTSTRAP, headers=headers)
    return None
