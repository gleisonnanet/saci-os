#!/usr/bin/env python3
"""Apply the EPUB changes to the installed Tribo OS core and keep a rollback."""

import argparse
import ast
import hashlib
import json
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile


def digest(data):
    return hashlib.sha256(data).hexdigest()


def installed_paths():
    core = Path('/usr/local/share/saci-installer').resolve(strict=True)
    if core not in (Path('/usr/tribo/core'), Path('/usr/local/share/saci-installer')):
        raise ValueError(f'Núcleo fora do caminho esperado: {core}')
    ui = (core / 'ui').resolve(strict=True)
    if ui not in (core / 'ui', Path('/usr/tribo/frontend')):
        raise ValueError(f'Interface fora do caminho esperado: {ui}')
    paths = {}
    for source in PATCHES:
        base = ui if source.startswith('web/') else core
        rel = source.removeprefix('web/').removeprefix('instalador/api/')
        target = base / rel
        if target.parent.resolve(strict=True) != target.parent:
            raise ValueError(f'Diretório inesperado: {target.parent}')
        paths[source] = target
    return paths


def read_file(path):
    if not os.path.lexists(path):
        return None, None
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o022:
        raise ValueError(f'Arquivo de sistema sem a proteção esperada: {path}')
    return path.read_bytes(), {'mode': stat.S_IMODE(info.st_mode), 'uid': info.st_uid, 'gid': info.st_gid}


def write_file(path, body, info):
    if body is None:
        path.unlink(missing_ok=True)
        return
    meta = info or {'mode': 0o644, 'uid': 0, 'gid': 0}
    with tempfile.NamedTemporaryFile(prefix='.tribo-epub-', dir=path.parent, delete=False) as stage:
        temp = Path(stage.name)
        try:
            stage.write(body)
            stage.flush()
            os.fchown(stage.fileno(), meta['uid'], meta['gid'])
            os.fchmod(stage.fileno(), meta['mode'])
            os.fsync(stage.fileno())
            os.replace(temp, path)
        finally:
            temp.unlink(missing_ok=True)


def prepare(paths, staging):
    original, updates = {}, {}
    for source, target in paths.items():
        old, info = read_file(target)
        original[source] = (old, info)
        if old is not None and digest(old) == RELEASE_DIGESTS[source]:
            continue
        local = staging / source
        local.parent.mkdir(parents=True, exist_ok=True)
        if old is not None:
            local.write_bytes(old)
        result = subprocess.run(
            ['/usr/bin/patch', '-s', '-f', '-F', '0', '-p1'],
            input=PATCHES[source], text=True, cwd=staging, stdout=subprocess.PIPE, stderr=subprocess.STDOUT
        )
        if result.returncode:
            if old is not None and local.is_file():
                local.write_bytes(old)
                reverse = subprocess.run(
                    ['/usr/bin/patch', '-C', '-s', '-f', '-R', '-F', '0', '-p1'],
                    input=PATCHES[source], text=True, cwd=staging, stdout=subprocess.PIPE, stderr=subprocess.STDOUT
                )
                if reverse.returncode == 0:
                    continue
            detail = result.stdout.strip()
            raise ValueError(f'A atualização não se aplica a {target}. Os arquivos em uso foram preservados.\n{detail}')
        body = local.read_bytes()
        if target.suffix == '.py':
            ast.parse(body, filename=str(target))
        elif target.suffix == '.json':
            json.loads(body)
        updates[source] = body
    return original, updates


def backup_files(original, updates):
    backup = Path(tempfile.mkdtemp(prefix='tribo-epub-', dir='/var/backups'))
    index = {}
    for source in updates:
        old, attrs = original[source]
        item = {'old': digest(old) if old is not None else None,
                'new': digest(updates[source]), 'attrs': attrs}
        if old is not None:
            path = backup / source
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(old)
        index[source] = item
    (backup / 'backup.json').write_text(json.dumps(index, indent=2), encoding='utf-8')
    return backup


def apply(paths, only_check):
    with tempfile.TemporaryDirectory(prefix='tribo-epub-') as directory:
        original, updates = prepare(paths, Path(directory))
    if not updates:
        print('O núcleo já contém as alterações de EPUB.')
    elif only_check:
        print(f'Prévia concluída. {len(updates)} arquivo(s) do núcleo podem ser atualizados.')
    else:
        backup = backup_files(original, updates)
        changed = []
        try:
            for source, body in updates.items():
                if read_file(paths[source])[0] != original[source][0]:
                    raise ValueError(f'Arquivo alterado durante a operação: {paths[source]}')
                write_file(paths[source], body, original[source][1])
                changed.append(source)
        except BaseException:
            for source in reversed(changed):
                write_file(paths[source], *original[source])
            raise
        print(f'Núcleo atualizado. Backup: {backup}')
        print('Salve seu trabalho e reinicie para carregar o núcleo.')


def restore(paths, backup):
    backup = backup.resolve(strict=True)
    info = backup.stat()
    if backup.parent != Path('/var/backups') or not backup.name.startswith('tribo-epub-') or info.st_uid != 0 or info.st_mode & 0o077:
        raise ValueError('Informe um diretório de backup criado por esta atualização.')
    index = json.loads((backup / 'backup.json').read_text(encoding='utf-8'))
    restore_items = {}
    for source, item in index.items():
        target = paths[source]
        current, _ = read_file(target)
        if current is None or digest(current) != item['new']:
            raise ValueError(f'{target} mudou desde a atualização. A restauração foi interrompida.')
        body = (backup / source).read_bytes() if item['old'] is not None else None
        if body is not None and digest(body) != item['old']:
            raise ValueError(f'Backup inválido para {target}.')
        restore_items[source] = (body, item['attrs'])
    for source, state in restore_items.items():
        write_file(paths[source], *state)
    print('Backup restaurado. Reinicie para carregar os arquivos anteriores.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--conferir', action='store_true')
    mode.add_argument('--aplicar', action='store_true')
    mode.add_argument('--restaurar', type=Path, metavar='BACKUP')
    args = parser.parse_args()
    if not sys.platform.startswith('freebsd') or os.geteuid() != 0:
        parser.error('Execute no Tribo OS instalado, com sudo.')
    os.umask(0o077)
    try:
        paths = installed_paths()
        if args.restaurar:
            restore(paths, args.restaurar)
        else:
            apply(paths, args.conferir)
    except (OSError, ValueError, SyntaxError, KeyError) as error:
        parser.exit(1, f'{error}\n')


PATCHES = {'instalador/api/domain_modules.py': 'diff --git a/instalador/api/domain_modules.py '
                                     'b/instalador/api/domain_modules.py\n'
                                     'index 02187e6..f3e679c 100644\n'
                                     '--- a/instalador/api/domain_modules.py\n'
                                     '+++ b/instalador/api/domain_modules.py\n'
                                     '@@ -225,7 +225,9 @@ async def dispatch_worker(ident: str, '
                                     'path: str, request: Request):\n'
                                     '                    and account_module(ident) and '
                                     "request.method=='POST')\n"
                                     '     remote_labels = '
                                     "(getattr(request.state,'tribo_note_labels',False) and "
                                     "ident==provider('workspace.files')\n"
                                     "                      and path=='etiquetas/aplicar' and "
                                     "request.method=='POST')\n"
                                     '-    remote_write = remote_music or remote_text or remote_code '
                                     'or remote_labels\n'
                                     '+    remote_workspace_action = (path in '
                                     "('pacotes/leitura','relatorios/abertura') and "
                                     "request.method=='POST'\n"
                                     '+                               and account_module(ident) and '
                                     "getattr(request.state,'tribo_workspace_action',None)==path)\n"
                                     '+    remote_write = remote_music or remote_text or remote_code '
                                     'or remote_labels or remote_workspace_action\n'
                                     '     remote_read = '
                                     "getattr(request.state,'tribo_app_read',False) and "
                                     "request.method in ('GET','HEAD')\n"
                                     '     if not remote_write and not remote_read and '
                                     "request.headers.get('origin') not in (None, "
                                     'request.app.state.media_origin, '
                                     "str(request.base_url).rstrip('/')):\n"
                                     '         raise HTTPException(403)\n',
 'instalador/api/main.py': 'diff --git a/instalador/api/main.py b/instalador/api/main.py\n'
                           'index 0210e9e..6ed4139 100644\n'
                           '--- a/instalador/api/main.py\n'
                           '+++ b/instalador/api/main.py\n'
                           '@@ -40,7 +40,8 @@ async def session_boundary(request, call_next):\n'
                           '             return '
                           "JSONResponse({'detail':'guest_network_only'},status_code=403)\n"
                           '     app_api = (\n'
                           "         path == '/api/volumes'\n"
                           "-        or path.startswith('/api/apps/')\n"
                           "+        or path.startswith(('/api/apps/','/api/leitor/'))\n"
                           "+        or path == '/api/loja/apps/compatibilidade'\n"
                           "         or path.startswith('/api/paje/app-services')\n"
                           "         or path.startswith('/api/nvidia-smi/')\n"
                           '     )\n',
 'instalador/api/tribo-policy.json': 'diff --git a/instalador/api/tribo-policy.json '
                                     'b/instalador/api/tribo-policy.json\n'
                                     'index cc96fdf..26dc28b 100644\n'
                                     '--- a/instalador/api/tribo-policy.json\n'
                                     '+++ b/instalador/api/tribo-policy.json\n'
                                     '@@ -4,6 +4,7 @@\n'
                                     '     "tribo-os--2dcf40fce3594620abee5b001143aa4a": "discos"\n'
                                     '   },\n'
                                     '   "owners": {\n'
                                     '+    "reading.epub": '
                                     '"tribo-os--3bd718f5e91b4ce397db725d33ae1f48",\n'
                                     '     "app.store": '
                                     '"tribo-os--1d896a7847da4ce6a3f21f912ba36992",\n'
                                     '     "system.dashboard": '
                                     '"tribo-os--fcfbafefb57c4302b431c381c07decba",\n'
                                     '     "storage.manager": '
                                     '"tribo-os--2dcf40fce3594620abee5b001143aa4a",\n',
 'instalador/api/tribo_caderno.py': 'diff --git a/instalador/api/tribo_caderno.py '
                                    'b/instalador/api/tribo_caderno.py\n'
                                    'index fdea00c..4d3a0ae 100644\n'
                                    '--- a/instalador/api/tribo_caderno.py\n'
                                    '+++ b/instalador/api/tribo_caderno.py\n'
                                    '@@ -1,5 +1,6 @@\n'
                                    ' """Private, session-gated SilverBullet space. Never relay a '
                                    'browser cookie."""\n'
                                    '-import asyncio, json, re\n'
                                    '+import asyncio, json, os, pwd, re, sqlite3\n'
                                    '+from contextlib import closing\n'
                                    ' from pathlib import Path\n'
                                    ' from urllib.parse import quote\n'
                                    ' import httpx\n'
                                    '@@ -13,6 +14,22 @@ lock=asyncio.Lock()\n'
                                    ' client=None\n'
                                    ' ticket=None\n'
                                    ' \n'
                                    '+def preferences(user, data=None):\n'
                                    '+    uid = pwd.getpwnam(user).pw_uid\n'
                                    "+    directory = Path('/var/db/tribo-texto')\n"
                                    '+    directory.mkdir(mode=0o700, exist_ok=True)\n'
                                    "+    path = directory / f'{uid}.sqlite3'\n"
                                    '+    fd = os.open(path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, '
                                    '0o600)\n'
                                    '+    os.close(fd)\n'
                                    '+    with closing(sqlite3.connect(path, timeout=5)) as db, db:\n'
                                    "+        db.execute('CREATE TABLE IF NOT EXISTS preferences (id "
                                    "INTEGER PRIMARY KEY CHECK (id=1), '\n"
                                    "+                   'font INTEGER NOT NULL, files INTEGER NOT "
                                    "NULL)')\n"
                                    '+        if data is not None:\n'
                                    "+            db.execute('INSERT OR REPLACE INTO preferences "
                                    "VALUES (1, ?, ?)', (data['font'], data['files']))\n"
                                    "+        row = db.execute('SELECT font, files FROM preferences "
                                    "WHERE id=1').fetchone()\n"
                                    "+        return {'font': row[0], 'files': bool(row[1])} if row "
                                    "else {'font': 16, 'files': True}\n"
                                    '+\n'
                                    '+\n'
                                    ' async def proxy(request,user,stamp,valid):\n'
                                    '     global client,ticket\n'
                                    "     origin=request.url.scheme+'://'+request.url.netloc\n"
                                    '@@ -36,6 +53,26 @@ async def proxy(request,user,stamp,valid):\n'
                                    "     if request.headers.get('sec-fetch-site','same-origin') not "
                                    "in ('same-origin','none'):\n"
                                    '         return Response(status_code=403)\n'
                                    '     if '
                                    "request.headers.get('sec-fetch-dest')=='serviceworker':return "
                                    'Response(status_code=403)\n'
                                    "+    if path=='.tribo/preferencias':\n"
                                    '+        data=None\n'
                                    "+        if request.method=='POST':\n"
                                    '+            if '
                                    "request.headers.get('content-type','').split(';')[0]!='application/json':\n"
                                    '+                return Response(status_code=415)\n'
                                    '+            try:\n'
                                    '+                raw=bytearray()\n'
                                    '+                async for block in request.stream():\n'
                                    '+                    raw.extend(block)\n'
                                    '+                    if len(raw)>1024:return '
                                    'Response(status_code=413)\n'
                                    '+                data=json.loads(raw)\n'
                                    '+                if (not isinstance(data,dict) or '
                                    "type(data.get('font')) is not int\n"
                                    "+                        or not 12<=data['font']<=32 or "
                                    "type(data.get('files')) is not bool):\n"
                                    '+                    return Response(status_code=422)\n'
                                    '+            except ValueError:return '
                                    'Response(status_code=400)\n'
                                    "+        elif request.method!='GET':\n"
                                    '+            return Response(status_code=405)\n'
                                    '+        result=await asyncio.to_thread(preferences,user,data)\n'
                                    '+        if not valid():return Response(status_code=401)\n'
                                    '+        return '
                                    "Response(json.dumps(result),media_type='application/json',headers={'Cache-Control':'private, "
                                    "no-store'})\n"
                                    "     if path=='.tribo/etiquetas/notas':\n"
                                    '         import domain_modules\n'
                                    "         if request.method!='GET':return "
                                    'Response(status_code=405)\n',
 'instalador/api/tribo_leitor.py': 'diff --git a/instalador/api/tribo_leitor.py '
                                   'b/instalador/api/tribo_leitor.py\n'
                                   'new file mode 100644\n'
                                   'index 0000000..b905747\n'
                                   '--- /dev/null\n'
                                   '+++ b/instalador/api/tribo_leitor.py\n'
                                   '@@ -0,0 +1,190 @@\n'
                                   '+"""Private per-account reading state. Only the active desktop '
                                   'can authorize it."""\n'
                                   '+\n'
                                   '+from contextlib import contextmanager\n'
                                   '+import json\n'
                                   '+import os\n'
                                   '+from pathlib import Path\n'
                                   '+import pwd\n'
                                   '+import re\n'
                                   '+import sqlite3\n'
                                   '+import time\n'
                                   '+import unicodedata\n'
                                   '+from uuid import UUID, uuid4\n'
                                   '+\n'
                                   '+from fastapi import APIRouter, HTTPException, Query, Request\n'
                                   '+from pydantic import BaseModel, Field\n'
                                   '+\n'
                                   "+STATE = Path('/var/db/tribo-leitor')\n"
                                   "+router = APIRouter(prefix='/api/leitor')\n"
                                   '+\n'
                                   '+\n'
                                   '+def fold(value):\n'
                                   "+    return ''.join(ch for ch in unicodedata.normalize('NFD', "
                                   'value.casefold()) if not unicodedata.combining(ch))\n'
                                   '+\n'
                                   '+\n'
                                   '+def book_path(value):\n'
                                   "+    if not value.startswith('Books/') or not "
                                   "value.lower().endswith('.epub') or len(value.split('/')) < 3 or "
                                   'len(value) > 2048 or any(\n'
                                   "+        not part or part.startswith(('.', '@')) or "
                                   "re.search(r'[\\\\\\x00-\\x1f]', part) for part in "
                                   "value.split('/')\n"
                                   '+    ):\n'
                                   "+        raise HTTPException(400, 'Selecione um EPUB organizado "
                                   "na biblioteca Livros.')\n"
                                   '+    return value\n'
                                   '+\n'
                                   '+\n'
                                   '+def clean_tags(tags):\n'
                                   '+    clean = []\n'
                                   '+    for raw in tags:\n'
                                   "+        tag = raw.strip().lstrip('#')\n"
                                   "+        if not re.fullmatch(r'[\\w-]{1,40}', tag):\n"
                                   "+            raise HTTPException(422, 'Use letras, números, _ ou "
                                   "- nas hashtags.')\n"
                                   '+        if all(fold(tag) != fold(existing) for existing in '
                                   'clean):\n'
                                   '+            clean.append(tag)\n'
                                   '+    return clean\n'
                                   '+\n'
                                   '+\n'
                                   '+@contextmanager\n'
                                   '+def database(request):\n'
                                   "+    account = getattr(request.state, 'tribo_reader_account', "
                                   'None)\n'
                                   '+    if not account:\n'
                                   '+        raise HTTPException(401)\n'
                                   '+    uid = pwd.getpwnam(account).pw_uid\n'
                                   '+    STATE.mkdir(mode=0o700, exist_ok=True)\n'
                                   "+    file = STATE / f'{uid}.sqlite3'\n"
                                   '+    fd = os.open(file, os.O_CREAT | os.O_NOFOLLOW | os.O_RDWR, '
                                   '0o600)\n'
                                   '+    os.close(fd)\n'
                                   '+    connection = sqlite3.connect(file, timeout=5)\n'
                                   '+    connection.row_factory = sqlite3.Row\n'
                                   "+    connection.create_function('fold', 1, fold)\n"
                                   "+    connection.create_function('has_tag', 2, lambda value, tag: "
                                   'any(fold(item) == tag for item in json.loads(value)))\n'
                                   '+    try:\n'
                                   '+        with connection:\n'
                                   '+            connection.execute("""CREATE TABLE IF NOT EXISTS '
                                   'progress (\n'
                                   '+                path TEXT PRIMARY KEY, section INTEGER NOT '
                                   'NULL, fraction REAL NOT NULL)""")\n'
                                   '+            connection.execute("""CREATE TABLE IF NOT EXISTS '
                                   'marks (\n'
                                   '+                id TEXT PRIMARY KEY, path TEXT NOT NULL, title '
                                   'TEXT NOT NULL, section INTEGER NOT NULL,\n'
                                   '+                fraction REAL NOT NULL, start INTEGER, end '
                                   'INTEGER, quote TEXT NOT NULL, note TEXT NOT NULL,\n'
                                   '+                category TEXT NOT NULL, tags TEXT NOT NULL, '
                                   'updated INTEGER NOT NULL)""")\n'
                                   "+            connection.execute('CREATE INDEX IF NOT EXISTS "
                                   "marks_section ON marks(path, section)')\n"
                                   '+            connection.execute("""CREATE TABLE IF NOT EXISTS '
                                   'preferences (\n'
                                   '+                singleton INTEGER PRIMARY KEY CHECK '
                                   '(singleton=1), font INTEGER NOT NULL, theme TEXT NOT NULL)""")\n'
                                   '+            yield connection\n'
                                   '+    finally:\n'
                                   '+        connection.close()\n'
                                   '+\n'
                                   '+\n'
                                   '+class Progress(BaseModel):\n'
                                   '+    path: str = Field(max_length=2048)\n'
                                   '+    section: int = Field(ge=0, le=12000)\n'
                                   '+    fraction: float = Field(ge=0, le=1)\n'
                                   '+\n'
                                   '+\n'
                                   '+class Mark(Progress):\n'
                                   '+    id: UUID | None = None\n'
                                   '+    title: str = Field(max_length=500)\n'
                                   '+    start: int | None = Field(default=None, ge=0, le=2097152)\n'
                                   '+    end: int | None = Field(default=None, ge=0, le=2097152)\n'
                                   "+    quote: str = Field(default='', max_length=1000)\n"
                                   "+    note: str = Field(default='', max_length=2000)\n"
                                   "+    category: str = Field(default='', max_length=80)\n"
                                   '+    tags: list[str] = Field(default_factory=list, '
                                   'max_length=15)\n'
                                   '+\n'
                                   '+\n'
                                   '+class Preferences(BaseModel):\n'
                                   '+    font: int = Field(ge=14, le=38)\n'
                                   "+    theme: str = Field(pattern='^(light|dark|sepia)$')\n"
                                   '+\n'
                                   '+\n'
                                   "+@router.get('/progresso')\n"
                                   '+def progress(request: Request, path: str):\n'
                                   '+    path = book_path(path)\n'
                                   '+    with database(request) as connection:\n'
                                   "+        row = connection.execute('SELECT section, fraction FROM "
                                   "progress WHERE path=?', (path,)).fetchone()\n"
                                   '+        return dict(row) if row else None\n'
                                   '+\n'
                                   '+\n'
                                   "+@router.post('/progresso')\n"
                                   '+def record_progress(request: Request, data: Progress):\n'
                                   '+    with database(request) as connection:\n'
                                   "+        connection.execute('INSERT INTO progress VALUES (?, ?, "
                                   "?) ON CONFLICT(path) DO UPDATE SET '\n"
                                   "+                           'section=excluded.section, "
                                   "fraction=excluded.fraction',\n"
                                   '+                           (book_path(data.path), data.section, '
                                   'data.fraction))\n'
                                   "+    return {'ok': True}\n"
                                   '+\n'
                                   '+\n'
                                   "+@router.get('/preferencias')\n"
                                   '+def preferences(request: Request):\n'
                                   '+    with database(request) as connection:\n'
                                   "+        row = connection.execute('SELECT font, theme FROM "
                                   "preferences WHERE singleton=1').fetchone()\n"
                                   "+        return dict(row) if row else {'font': 20, 'theme': "
                                   "'sepia'}\n"
                                   '+\n'
                                   '+\n'
                                   "+@router.post('/preferencias')\n"
                                   '+def record_preferences(request: Request, data: Preferences):\n'
                                   '+    with database(request) as connection:\n'
                                   "+        connection.execute('INSERT OR REPLACE INTO preferences "
                                   "VALUES (1, ?, ?)', (data.font, data.theme))\n"
                                   "+    return {'ok': True}\n"
                                   '+\n'
                                   '+\n'
                                   "+@router.get('/categorias')\n"
                                   '+def categories(request: Request):\n'
                                   '+    with database(request) as connection:\n'
                                   "+        return [row['category'] for row in connection.execute(\n"
                                   '+            "SELECT DISTINCT category FROM marks WHERE '
                                   'category<>\'\' ORDER BY fold(category)")]\n'
                                   '+\n'
                                   '+\n'
                                   "+@router.get('/marcadores')\n"
                                   "+def markers(request: Request, q: str = Query('', "
                                   "max_length=200), category: str = Query('', max_length=80),\n"
                                   '+            path: str | None = None, section: int | None = '
                                   'Query(None, ge=0, le=12000),\n'
                                   '+            offset: int = Query(0, ge=0), limit: int = '
                                   'Query(100, ge=1, le=250)):\n'
                                   '+    clauses, args = [], []\n'
                                   '+    if path is not None:\n'
                                   "+        clauses.append('path=?')\n"
                                   '+        args.append(book_path(path))\n'
                                   '+    if section is not None:\n'
                                   "+        clauses.append('section=?')\n"
                                   '+        args.append(section)\n'
                                   '+    if category:\n'
                                   "+        clauses.append('fold(category)=?')\n"
                                   '+        args.append(fold(category))\n'
                                   '+    for token in q.split():\n'
                                   "+        if token.startswith('#') and len(token) > 1:\n"
                                   "+            clauses.append('has_tag(tags, ?)')\n"
                                   '+            args.append(fold(token[1:]))\n'
                                   '+        else:\n'
                                   '+            clauses.append("instr(fold(title || \' \' || quote '
                                   '|| \' \' || note || \' \' || category || \' \' || tags), ?)>0")\n'
                                   '+            args.append(fold(token))\n'
                                   "+    where = ' WHERE ' + ' AND '.join(clauses) if clauses else "
                                   "''\n"
                                   '+    with database(request) as connection:\n'
                                   "+        rows = connection.execute('SELECT * FROM marks'+where+' "
                                   "ORDER BY updated DESC, id LIMIT ? OFFSET ?',\n"
                                   '+                                  (*args, limit + 1, '
                                   'offset)).fetchall()\n'
                                   "+        return {'marks': [dict(row, "
                                   "tags=json.loads(row['tags'])) for row in rows[:limit]], 'more': "
                                   'len(rows)>limit}\n'
                                   '+\n'
                                   '+\n'
                                   "+@router.post('/marcadores')\n"
                                   '+def save_marker(request: Request, data: Mark):\n'
                                   '+    path = book_path(data.path)\n'
                                   '+    if (data.start is None) != (data.end is None) or '
                                   '(data.start is not None and data.start >= data.end):\n'
                                   "+        raise HTTPException(422, 'Seleção de texto inválida.')\n"
                                   '+    tags = clean_tags(data.tags)\n'
                                   '+    with database(request) as connection:\n'
                                   '+        if data.id:\n'
                                   '+            ident = str(data.id)\n'
                                   "+            changed = connection.execute('UPDATE marks SET "
                                   "note=?, category=?, tags=?, updated=? WHERE id=?',\n"
                                   '+                                         (data.note.strip(), '
                                   'data.category.strip(), json.dumps(tags, ensure_ascii=False),\n'
                                   '+                                          time.time_ns(), '
                                   'ident))\n'
                                   '+            if changed.rowcount != 1:\n'
                                   "+                raise HTTPException(404, 'Marcador "
                                   "inexistente.')\n"
                                   '+        else:\n'
                                   '+            ident = str(uuid4())\n'
                                   "+            connection.execute('INSERT INTO marks VALUES (?, ?, "
                                   "?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',\n"
                                   '+                               (ident, path, data.title, '
                                   'data.section, data.fraction, data.start, data.end,\n'
                                   '+                                data.quote, data.note.strip(), '
                                   'data.category.strip(), json.dumps(tags, ensure_ascii=False),\n'
                                   '+                                time.time_ns()))\n'
                                   "+    return {'id': ident}\n"
                                   '+\n'
                                   '+\n'
                                   "+@router.delete('/marcadores/{ident}')\n"
                                   '+def delete_marker(request: Request, ident: UUID):\n'
                                   '+    with database(request) as connection:\n'
                                   "+        if connection.execute('DELETE FROM marks WHERE id=?', "
                                   '(str(ident),)).rowcount != 1:\n'
                                   "+            raise HTTPException(404, 'Marcador inexistente.')\n"
                                   "+    return {'ok': True}\n",
 'instalador/api/tribo_windows.py': 'diff --git a/instalador/api/tribo_windows.py '
                                    'b/instalador/api/tribo_windows.py\n'
                                    'index 23888db..62813ad 100644\n'
                                    '--- a/instalador/api/tribo_windows.py\n'
                                    '+++ b/instalador/api/tribo_windows.py\n'
                                    '@@ -14,7 +14,7 @@ import domain_modules\n'
                                    ' \n'
                                    ' peers = {}\n'
                                    ' kiosk = {}\n'
                                    '-ALLOWED = '
                                    "{'workspace.files','storage.manager','system.diagnostics','audio.library','video.player','text.editor','development.code'}\n"
                                    '+ALLOWED = '
                                    "{'workspace.files','storage.manager','system.diagnostics','audio.library','video.player','text.editor','development.code','reading.epub'}\n"
                                    ' READ = '
                                    "re.compile(r'(service-workspace\\.files/(home|pastas|git-history|item|media|conteudo|analysis|volumes|remotos|seletor(?:/arquivo)?)|service-media\\.music/musica/(perfil|faixas|detalhes|audio|capa|playlists|criacoes(?:/[0-9a-f-]{36})?)|service-storage\\.manager/(inventory|analysis/[\\w.-]+|cleanup)|service-system\\.diagnostics/diagnostico)')\n"
                                    ' \n'
                                    ' def available(ident):\n'
                                    '@@ -31,6 +31,9 @@ def available(ident):\n'
                                    '         return False\n'
                                    ' \n'
                                    ' def attach(app, identity, cookie, sessions):\n'
                                    '+    from tribo_leitor import router as reader\n'
                                    '+    app.include_router(reader)\n'
                                    '+\n'
                                    "     @app.websocket('/api/tribo/windows')\n"
                                    '     async def windows(ws:WebSocket):\n'
                                    "         local=ws.url.scheme=='ws'\n"
                                    '@@ -140,7 +143,8 @@ def attach(app, identity, cookie, '
                                    'sessions):\n'
                                    ' \n'
                                    "     @app.middleware('http')\n"
                                    '     async def app_origin(request:Request,call_next):\n'
                                    "-        if request.url.path.startswith('/api/caderno/'):\n"
                                    "+        reading = request.url.path.startswith('/api/leitor/')\n"
                                    '+        if reading or '
                                    "request.url.path.startswith('/api/caderno/'):\n"
                                    '             from tribo_caderno import proxy\n'
                                    "             if request.scope['server'][1]==8000:\n"
                                    "                 if request.url.netloc!='127.0.0.1:8000' or not "
                                    "request.client or request.client.host!='127.0.0.1':\n"
                                    '@@ -158,6 +162,29 @@ def attach(app, identity, cookie, '
                                    'sessions):\n'
                                    '             else:\n'
                                    '                 return Response(status_code=403)\n'
                                    '             if not name or not stamp or not valid():return '
                                    'Response(status_code=401)\n'
                                    '+            if reading:\n'
                                    '+                owner = '
                                    "webapps.registry.POLICY['owners'].get('reading.epub')\n"
                                    '+                if not owner or not available(owner):return '
                                    'Response(status_code=403)\n'
                                    "+                origin = request.headers.get('origin')\n"
                                    "+                app_origin = ('http://127.0.0.1:8001' if "
                                    "request.scope['server'][1] == 8000\n"
                                    '+                              else '
                                    "'https://'+request.url.netloc)\n"
                                    '+                if origin not in (None, app_origin):return '
                                    'Response(status_code=403)\n'
                                    "+                if request.method not in ('GET','HEAD') and "
                                    'origin != app_origin:\n'
                                    '+                    return Response(status_code=403)\n'
                                    "+                if request.method == 'POST':\n"
                                    '+                    if '
                                    "request.headers.get('content-type','').split(';')[0] != "
                                    "'application/json':\n"
                                    '+                        return Response(status_code=415)\n'
                                    '+                    try:\n'
                                    '+                        if not 0 <= '
                                    "int(request.headers.get('content-length','-1')) <= 16384:\n"
                                    '+                            return Response(status_code=413)\n'
                                    '+                    except ValueError:return '
                                    'Response(status_code=400)\n'
                                    '+                request.state.tribo_reader_account = name\n'
                                    '+                response = await call_next(request)\n'
                                    "+                response.headers['Cache-Control'] = 'private, "
                                    "no-store'\n"
                                    "+                if origin == 'http://127.0.0.1:8001':\n"
                                    '+                    '
                                    "response.headers['Access-Control-Allow-Origin'] = origin\n"
                                    '+                    '
                                    "response.headers['Access-Control-Allow-Credentials'] = 'true'\n"
                                    '+                return response\n'
                                    '             if not '
                                    "available(webapps.registry.POLICY['owners']['text.editor']):return "
                                    'Response(status_code=403)\n'
                                    '             return await proxy(request,name,stamp,valid)\n'
                                    "         if request.scope['server'][1]!=8446:return await "
                                    'call_next(request)\n'
                                    '@@ -170,6 +197,11 @@ def attach(app, identity, cookie, '
                                    'sessions):\n'
                                    '         path=request.url.path\n'
                                    "         origin=request.headers.get('origin')\n"
                                    '         if origin and '
                                    "origin!='https://'+request.url.netloc:return "
                                    'Response(status_code=403)\n'
                                    "+        if path=='/api/loja/apps/compatibilidade' and "
                                    "request.method=='GET':\n"
                                    '+            request.state.tribo_compatibility=True\n'
                                    '+            response=await call_next(request)\n'
                                    "+            response.headers['Cache-Control']='private, "
                                    "no-store'\n"
                                    '+            return response\n'
                                    "         writing=request.method not in ('GET','HEAD')\n"
                                    '         if writing:\n'
                                    '             allowed={\n'
                                    '@@ -178,11 +210,17 @@ def attach(app, identity, cookie, '
                                    'sessions):\n'
                                    "                 'DELETE':r'playlists/[0-9]+',\n"
                                    '             }.get(request.method)\n'
                                    "             prefix='/api/apps/service-media.music/musica/'\n"
                                    '-            if (not allowed or not path.startswith(prefix) or '
                                    'not re.fullmatch(allowed,path[len(prefix):])\n'
                                    "-                or origin!='https://'+request.url.netloc\n"
                                    "+            if (origin!='https://'+request.url.netloc\n"
                                    '                 or '
                                    "request.headers.get('content-type','').split(';')[0]!='application/json'):\n"
                                    '                 return Response(status_code=403)\n'
                                    '-            request.state.tribo_music_write=True\n'
                                    '+            '
                                    "workspace_actions={'/api/apps/service-workspace.files/pacotes/leitura':'pacotes/leitura',\n"
                                    '+                               '
                                    "'/api/apps/service-workspace.files/relatorios/abertura':'relatorios/abertura'}\n"
                                    "+            if request.method=='POST' and path in "
                                    'workspace_actions:\n'
                                    '+                '
                                    'request.state.tribo_workspace_action=workspace_actions[path]\n'
                                    '+            elif allowed and path.startswith(prefix) and '
                                    're.fullmatch(allowed,path[len(prefix):]):\n'
                                    '+                request.state.tribo_music_write=True\n'
                                    '+            else:\n'
                                    '+                return Response(status_code=403)\n'
                                    '         try:\n'
                                    "             if path.startswith('/api/'):\n"
                                    '                 request.state.tribo_app_read=True\n',
 'instalador/api/webapps.py': 'diff --git a/instalador/api/webapps.py b/instalador/api/webapps.py\n'
                              'index c5554f6..444d68e 100644\n'
                              '--- a/instalador/api/webapps.py\n'
                              '+++ b/instalador/api/webapps.py\n'
                              '@@ -159,22 +159,81 @@ FILE_TYPES = {\n'
                              "     'image/webp': ('image','webp'), 'image/gif': ('image','gif'),\n"
                              "     'image/svg+xml': ('image','svg'), 'image/avif': "
                              "('image','avif'),\n"
                              "     'application/pdf': ('document','pdf'), 'text/plain': "
                              "('document','txt'),\n"
                              "+    'application/epub+zip': ('document','epub'),\n"
                              "     'text/markdown': ('document','md markdown'), 'text/csv': "
                              "('document','csv'),\n"
                              "     'application/vnd.oasis.opendocument.text': ('document','odt'),\n"
                              '     '
                              "'application/vnd.openxmlformats-officedocument.wordprocessingml.document': "
                              "('document','docx'),\n"
                              "     'model/gltf+json': ('model','gltf'), 'model/gltf-binary': "
                              "('model','glb'),\n"
                              "     'model/obj': ('model','obj'), 'application/x-blender': "
                              "('model','blend'),\n"
                              ' }\n'
                              "-DEFAULT_ICONS={'pdf':'pdf','txt':'text','csv':'csv','svg':'vector','gltf':'3d-model',\n"
                              "+DEFAULT_ICONS={'epub':'ebook','pdf':'pdf','txt':'text','csv':'csv','svg':'vector','gltf':'3d-model',\n"
                              '                '
                              "'glb':'3d-model','obj':'3d-model','blend':'3d-model'}\n"
                              ' \n'
                              ' \n'
                              '+MIME_NAME = '
                              "re.compile(r'[a-z0-9][a-z0-9!#$&^_.+-]{0,63}/[a-z0-9][a-z0-9!#$&^_.+-]{0,63}')\n"
                              "+EXTENSION = re.compile(r'[a-z0-9][a-z0-9_+-]{0,23}')\n"
                              "+MIME_GROUPS = {'audio':'audio', 'video':'video', 'image':'image', "
                              "'model':'model'}\n"
                              '+\n'
                              '+\n'
                              '+def effective_file_types(preferences):\n'
                              '+    definitions = {mime: (group, extensions.split()) for mime, '
                              '(group, extensions) in FILE_TYPES.items()}\n'
                              '+    used = {extension for _, extensions in definitions.values() for '
                              'extension in extensions}\n'
                              "+    custom = preferences.get('customTypes')\n"
                              '+    if not isinstance(custom, dict):\n'
                              '+        return definitions\n'
                              '+    for mime, extensions in custom.items():\n'
                              '+        if (mime not in definitions and MIME_NAME.fullmatch(mime)\n'
                              '+                and isinstance(extensions, list) and 0 < '
                              'len(extensions) <= 12\n'
                              '+                and all(isinstance(ext, str) and '
                              'EXTENSION.fullmatch(ext) and ext not in used for ext in '
                              'extensions)):\n'
                              "+            group = MIME_GROUPS.get(mime.split('/', 1)[0], "
                              "'document')\n"
                              '+            definitions[mime] = (group, '
                              'list(dict.fromkeys(extensions)))\n'
                              '+            used.update(extensions)\n'
                              '+    return definitions\n'
                              '+\n'
                              '+\n'
                              '+def supports_mime(manifest, mime):\n'
                              "+    offered = manifest.get('mimeTypes')\n"
                              '+    return isinstance(offered, list) and (mime in offered or '
                              "mime.split('/', 1)[0]+'/*' in offered)\n"
                              '+\n'
                              '+\n'
                              '+def change_file_type(model, state, key, action, extensions):\n'
                              '+    mime = key.strip().lower()\n'
                              "+    prefs = state.setdefault('associations', {})\n"
                              "+    custom = prefs.setdefault('customTypes', {})\n"
                              "+    if action == 'remove':\n"
                              '+        if mime in FILE_TYPES:\n'
                              "+            raise HTTPException(409, 'Este tipo MIME faz parte do "
                              "sistema.')\n"
                              '+        if mime not in custom:\n'
                              "+            raise HTTPException(404, 'Tipo MIME personalizado não "
                              "encontrado.')\n"
                              '+        del custom[mime]\n'
                              "+        for group in ('defaults', 'icons'):\n"
                              '+            prefs.get(group, {}).pop(mime, None)\n'
                              '+        return\n'
                              "+    if action != 'add' or not MIME_NAME.fullmatch(mime):\n"
                              "+        raise HTTPException(422, 'Informe um tipo MIME no formato "
                              "tipo/subtipo.')\n"
                              "+    if mime in model['types'] or mime in custom:\n"
                              "+        raise HTTPException(409, 'Este tipo MIME já existe.')\n"
                              '+    if not isinstance(extensions, list) or not 0 < len(extensions) '
                              '<= 12 or not all(isinstance(item,str) for item in extensions):\n'
                              "+        raise HTTPException(422, 'Informe de uma a doze extensões de "
                              "arquivo.')\n"
                              "+    extensions = list(dict.fromkeys(item.strip().lower().lstrip('.') "
                              'for item in extensions))\n'
                              '+    if not all(EXTENSION.fullmatch(ext) for ext in extensions):\n'
                              "+        raise HTTPException(422, 'Extensão inválida.')\n"
                              "+    reserved = {ext for item in model['types'].values() for ext in "
                              "item['extensions']}\n"
                              '+    duplicate = sorted(set(extensions) & reserved)\n'
                              '+    if duplicate:\n'
                              "+        raise HTTPException(409, 'Extensão já cadastrada: ' + ', "
                              "'.join('.'+ext for ext in duplicate))\n"
                              '+    if len(custom) >= 256:\n'
                              "+        raise HTTPException(409, 'Limite de tipos MIME "
                              "personalizados atingido.')\n"
                              '+    custom[mime] = extensions\n'
                              '+\n'
                              '+\n'
                              ' def file_handlers():\n'
                              '     from tribo_controls import config,lock as profile_lock\n'
                              '     icons=sorted(p.stem for p in '
                              "(UI/'app/paje/icons/system/mimetypes').glob('mime-*.svg')\n"
                              "                  if re.fullmatch('mime-[a-z0-9-]+',p.stem))\n"
                              '     with profile_lock:\n'
                              "         preferences=config().get('associations',{})\n"
                              '+    definitions=effective_file_types(preferences)\n'
                              '     apps=[]\n'
                              "     if os.access('/usr/local/bin/firefox',os.X_OK) or "
                              "os.access('/usr/local/lib/firefox/firefox',os.X_OK):\n"
                              '         '
                              "apps.append(dict(id='externo-firefox',name='Firefox',types=['browser']))\n"
                              '@@ -186,26 +245,29 @@ def file_handlers():\n'
                              '             '
                              "manifest=json.loads((directory/'tribo.json').read_text())\n"
                              "             if receipt['publicador']!='tribo-os' or "
                              'registry.mount_name(receipt)!=directory.name or '
                              "manifest['id']!=receipt['id']:\n"
                              '                 continue\n'
                              "-            offered=manifest.get('mimeTypes',[])\n"
                              '-            if not isinstance(offered,list):\n'
                              '-                continue\n'
                              '-            accepted=[mime for mime in FILE_TYPES if mime in offered '
                              "or mime.split('/')[0]+'/*' in offered]\n"
                              '+            accepted=[mime for mime in definitions if '
                              'supports_mime(manifest, mime)]\n'
                              '             if accepted:\n'
                              '                 '
                              "apps.append(dict(id=directory.name,name=manifest['nome'],types=accepted))\n"
                              '         except (OSError,ValueError,KeyError,TypeError):\n'
                              '             continue\n'
                              '     types={}\n'
                              '-    for mime,(group,ext) in FILE_TYPES.items():\n'
                              "-        icon='mime-'+DEFAULT_ICONS.get(ext.split()[0],group)\n"
                              '-        '
                              'types[mime]=dict(group=group,extensions=ext.split(),icon=icon)\n'
                              '+    for mime,(group,extensions) in definitions.items():\n'
                              "+        icon='mime-'+DEFAULT_ICONS.get(extensions[0],group)\n"
                              '+        '
                              'types[mime]=dict(group=group,extensions=extensions,icon=icon,custom=mime '
                              'not in FILE_TYPES)\n'
                              "     choices={key:[a['id'] for a in apps if key in a['types']] for "
                              "key in ['browser',*types]}\n"
                              '+    preferred_reader = '
                              "registry.POLICY['owners'].get('reading.epub')\n"
                              "+    epub_choices = choices['application/epub+zip']\n"
                              '+    if preferred_reader in epub_choices:\n'
                              '+        epub_choices.insert(0, '
                              'epub_choices.pop(epub_choices.index(preferred_reader)))\n'
                              "     for group in {v['group'] for v in types.values()}:\n"
                              "         choices[group]=[a['id'] for a in apps if any(a['id'] in "
                              "choices[k] for k,v in types.items() if v['group']==group)]\n"
                              "     defaults={k:v for k,v in preferences.get('defaults',{}).items() "
                              'if v in choices.get(k,[])}\n'
                              "     overrides={k:v for k,v in preferences.get('icons',{}).items() if "
                              'k in types and v in icons}\n'
                              '     for mime,item in types.items():\n'
                              '         options=choices[mime]\n'
                              "-        handler=defaults.get(mime,defaults.get(item['group']))\n"
                              '+        handler=defaults.get(mime)\n'
                              '+        if handler is None:\n'
                              "+            handler=preferred_reader if mime=='application/epub+zip' "
                              "and preferred_reader in options else defaults.get(item['group'])\n"
                              "         item['handler']=handler if handler in options else "
                              'next(iter(options),None)\n'
                              "         item['icon']=overrides.get(mime,item['icon'])\n"
                              '     return '
                              'dict(apps=apps,types=types,icons=icons,choices=choices,defaults=defaults,overrides=overrides)\n'
                              '@@ -217,6 +279,22 @@ def associations(request:Request):\n'
                              '     return file_handlers()\n'
                              ' \n'
                              ' \n'
                              "+@router.get('/compatibilidade')\n"
                              "+def compatible_apps(request: Request, nome: str = ''):\n"
                              "+    if not getattr(request.state,'tribo_compatibility',False):\n"
                              '+        check_local(request)\n'
                              "+    if not nome or len(nome)>255 or '/' in nome or '\\\\' in nome:\n"
                              "+        raise HTTPException(400, 'Informe o nome de um arquivo.')\n"
                              "+    extension=Path(nome).suffix.lower().removeprefix('.')\n"
                              '+    mime=next((kind for kind, item in '
                              "file_handlers()['types'].items() if extension in "
                              "item['extensions']),None)\n"
                              '+    apps=[]\n'
                              '+    if mime:\n'
                              '+        for ident,item in git_catalog.entries(INSTALLED).items():\n'
                              '+            if valid(ident) and supports_mime(item,mime):\n'
                              "+                apps.append({'id':ident,'nome':item.get('nome') or "
                              'ident})\n'
                              "+    return {'mime':mime,'apps':sorted(apps,key=lambda "
                              "app:app['nome'].casefold())}\n"
                              '+\n'
                              '+\n'
                              " @router.post('/associacoes')\n"
                              ' def associate(request:Request, change:dict):\n'
                              '     from tribo_controls import config,save,lock as profile_lock\n'
                              '@@ -227,6 +305,11 @@ def associate(request:Request, change:dict):\n'
                              '         kind,key,value=(change.get(k) for k in '
                              "('kind','key','value'))\n"
                              '         if not all(isinstance(v,str) for v in (kind,key,value)):\n'
                              "             raise HTTPException(422,'invalid_association')\n"
                              "+        if kind=='type':\n"
                              '+            state=config()\n'
                              '+            '
                              "change_file_type(model,state,key,value,change.get('extensions'))\n"
                              '+            save(state)\n'
                              '+            return file_handlers()\n'
                              "         if kind=='icons' and key in model['types']:\n"
                              "             options=model['icons']\n"
                              "         elif kind=='defaults' and key in model['choices']:\n",
 'web/paje-ui/js/core/WorkspacePicker.js': 'diff --git a/web/paje-ui/js/core/WorkspacePicker.js '
                                           'b/web/paje-ui/js/core/WorkspacePicker.js\n'
                                           'index d5e0dcd..92d644e 100644\n'
                                           '--- a/web/paje-ui/js/core/WorkspacePicker.js\n'
                                           '+++ b/web/paje-ui/js/core/WorkspacePicker.js\n'
                                           '@@ -6,12 +6,8 @@\n'
                                           '   })[(document.documentElement.lang || '
                                           'navigator.language).slice(0,2)] ||\n'
                                           "     ['Abrir','Cancelar','Nenhum arquivo "
                                           "encontrado','Não foi possível ler o Workspace','Buscar "
                                           "nesta pasta']\n"
                                           ' \n'
                                           '-  const api = new URL(\n'
                                           '-    window.TriboOrigin\n'
                                           '-      ? '
                                           "window.TriboOrigin.apiUrl('/api/apps/service-workspace.files/seletor')\n"
                                           "-      : '/api/apps/service-workspace.files/seletor',\n"
                                           '-    location.href\n'
                                           '-  )\n'
                                           '+  const api = new '
                                           "URL('/api/apps/service-workspace.files/seletor', "
                                           'location.href)\n'
                                           "+  if (api.protocol === 'http:') api.port = "
                                           "({8001:'8000',8766:'8765'})[api.port] || api.port\n"
                                           ' \n'
                                           '   async function '
                                           "pick({accept='',multiple=false,pathsOnly=false}={}) {\n"
                                           "     const host=document.createElement('div')\n"}

RELEASE_DIGESTS = {'instalador/api/domain_modules.py': 'd0fd0fe1d90ba06d95c9d24b546c565e20b56daec5cf8e3f17eb080166922f98',
 'instalador/api/main.py': '2b7e37cdc1dfd64e1c124d0f0b8505edb22eda6d7ad2d2e56e0180fb6f1276a6',
 'instalador/api/tribo-policy.json': '10a1204e5f65ffa737917f34adbfda69a334d0480d1babff10d0d7a6721a9241',
 'instalador/api/tribo_caderno.py': 'fa1de5c8d78ff71af0a613a423e0ccb7ac9073c42f2c4075811a246799df882b',
 'instalador/api/tribo_leitor.py': '6a6b7b515bca646ace1853919d38a6a9d8884dfd9cd7d3041f921287f8aafa88',
 'instalador/api/tribo_windows.py': 'f732635b465fb4b590c75d17ffe33c1c88f6ad1fd23332189bc566c192ce2d96',
 'instalador/api/webapps.py': '618ef2ed805b08abbc858e20eb699fa28b57ed3afd5f3892f79db8abf23a0b26',
 'web/paje-ui/js/core/WorkspacePicker.js': 'b2ef288a3477a25146ae0c6209815d80b28393784f1c02e13b0a30909f33fa09'}

if __name__ == '__main__':
    main()
