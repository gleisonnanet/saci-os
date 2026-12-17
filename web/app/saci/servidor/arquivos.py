"""Read directory metadata inside the Pajé workspace."""
from contextlib import contextmanager
from datetime import datetime, timezone
import os
import pwd
import shutil
import stat
import base64
from pathlib import Path
import errno
import json
import uuid
from contextlib import ExitStack
from typing import Literal
from pydantic import BaseModel

from fastapi import APIRouter, HTTPException

router = APIRouter()
ACCOUNT = pwd.getpwuid(os.geteuid())
WORKSPACE = os.path.join(ACCOUNT.pw_dir, 'pajeWorkspace')
from servidor.biblioteca import music_router
router.include_router(music_router(WORKSPACE, Path(ACCOUNT.pw_dir)/".cache/paje"))
FOLDERS = ('Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Projects', 'Videos')
DIRECTORY = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW

def parts(path):
    if not path:
        return []
    names = path.split('/')
    if names[0] == '.saci-lixeira':
        raise HTTPException(403, 'Área reservada à lixeira.')
    if any(n in ('', '.', '..') or '\x00' in n for n in names):
        raise HTTPException(400, 'Caminho fora do pajeWorkspace.')
    return names

def open_workspace():
    try:
        return os.open(WORKSPACE, DIRECTORY)
    except FileNotFoundError:
        try:
            os.mkdir(WORKSPACE, 0o700)
        except FileExistsError:
            pass
        fd = os.open(WORKSPACE, DIRECTORY)
        try:
            for name in FOLDERS:
                try:
                    os.mkdir(name, 0o700, dir_fd=fd)
                except FileExistsError:
                    pass
        except BaseException:
            os.close(fd)
            raise
        return fd


@contextmanager
def directory(names):
    try:
        fd = open_workspace()
    except OSError as exc:
        raise HTTPException(503, 'pajeWorkspace indisponível para a conta ' + ACCOUNT.pw_name) from exc
    try:
        for name in names:
            child = os.open(name, DIRECTORY, dir_fd=fd)
            os.close(fd)
            fd = child
        yield fd
    except FileExistsError:
        raise HTTPException(409, 'Já existe um item com esse nome.')
    except PermissionError:
        raise HTTPException(403, 'Sem permissão para ler esta pasta.')
    except (NotADirectoryError, FileNotFoundError):
        raise HTTPException(404, 'Pasta indisponível.')
    except OSError as exc:
        raise HTTPException(409 if exc.errno in (errno.ELOOP,errno.ENOTEMPTY) else 400, exc.strerror) from exc
    finally:
        os.close(fd)

# Contract consumed by ProjectTypes.js and the details panel.
PROJECT_MARKERS = frozenset("""
package.json node_modules deno.json bun.lockb pyproject.toml requirements.txt
main.py manage.py .venv venv Pipfile Cargo.toml go.mod pom.xml build.gradle
Gemfile composer.json Dockerfile docker-compose.yml Makefile CMakeLists.txt
index.html .git .env
""".split())


def folder_summary(parent_fd, name):
    try:
        fd = os.dup(parent_fd) if name is None else os.open(name, DIRECTORY, dir_fd=parent_fd)
        try:
            with os.scandir(fd) as children:
                found = []
                count = 0
                for child in children:
                    count += 1
                    if child.name in PROJECT_MARKERS:
                        found.append(child.name)
                    if count > 2048:
                        # Bound work per sibling even for large media or package directories.
                        found = []
                        for marker in PROJECT_MARKERS:
                            try:
                                os.stat(marker, dir_fd=fd, follow_symlinks=False)
                                found.append(marker)
                            except FileNotFoundError:
                                pass
                        return None, sorted(found)
                return count, sorted(found)
        finally:
            os.close(fd)
    except (PermissionError, FileNotFoundError, NotADirectoryError):
        return None, []


MEDIA_CACHE = Path(ACCOUNT.pw_dir)/'.cache/paje/saci-media'
MEDIA_MIME = {'.mp3':'audio/mpeg','.ogg':'audio/ogg','.opus':'audio/ogg','.flac':'audio/flac',
              '.wav':'audio/wav','.m4a':'audio/mp4','.aac':'audio/aac','.mp4':'video/mp4',
              '.webm':'video/webm','.mov':'video/quicktime','.webp':'image/webp','.bmp':'image/bmp',
              '.avif':'image/avif','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.gif':'image/gif'}


def media_cache(info):
    return MEDIA_CACHE/f'{info.st_dev}-{info.st_ino}-{info.st_size}-{info.st_mtime_ns}'


def player_path(mime):
    ident = {'video':'boitata','audio':'uirapuru'}.get(mime.split('/')[0])
    if ident:
        registry = Path('/var/db/saci-webapps')
        if (registry/(ident+'.link')).is_file():
            return '/live/app/'+ident+'/index.html'
        if (registry/ident/'index.html').is_file():
            return '/app/'+ident+'/index.html'
    return None


def inline_media(data, mime):
    return 'data:'+mime+';base64,'+base64.b64encode(data).decode('ascii')


def entry(name, path, info, parent_fd):
    count, markers = folder_summary(parent_fd, name if path else None) if stat.S_ISDIR(info.st_mode) else (0, [])
    thumbnail = ''
    if stat.S_ISREG(info.st_mode):
        try:
            with (media_cache(info)/'poster.jpg').open('rb') as poster:
                small = poster.read(16385)
            if len(small) <= 16384:
                thumbnail = inline_media(small, 'image/jpeg')
        except FileNotFoundError:
            pass
    return dict(name=name, path=path, parent=path.rpartition('/')[0],
                type='dir' if stat.S_ISDIR(info.st_mode) else 'file',
                size=info.st_size, childCount=count, markers=markers, hidden=name.startswith('.'),
                mtime=datetime.fromtimestamp(info.st_mtime,timezone.utc).isoformat(),
                permissions=stat.filemode(info.st_mode), owner=str(info.st_uid),
                starred=False, content='', src=thumbnail)

@router.get('/home')
def home():
    with directory([]) as fd:
        total, used, free = shutil.disk_usage(fd)
    return dict(path='/',user=ACCOUNT.pw_name,total=total,used=used,free=free,
                percent=round(100*used/total) if total else 0)

@router.get('/pastas')
def list_folder(path: str = ''):
    if path == '.Trash':
        return trash_entries()
    with directory(parts(path)) as fd:
        result = []
        with os.scandir(fd) as children:
            for child in children:
                if child.name.startswith('.'):
                    continue
                try:
                    info = child.stat(follow_symlinks=False)
                except FileNotFoundError:
                    continue
                result.append(entry(child.name, '/'.join(filter(None,(path,child.name))), info, fd))
        return result

@router.get('/item')
def item(path: str = ''):
    names = parts(path)
    with directory(names[:-1]) as fd:
        if not names:
            return entry('Início','',os.fstat(fd),fd)
        return entry(names[-1],path,os.stat(names[-1],dir_fd=fd,follow_symlinks=False),fd)


class Operation(BaseModel):
    action: Literal['mkdir','create','rename','move','copy','trash','restore','remove','empty']
    path: str = ''
    name: str = ''
    destination: str = ''
    content: str = ''


def normal_path(path):
    names = parts(path)
    if names and names[0] == '.Trash':
        raise HTTPException(400,'Use as ações da lixeira.')
    return names


def filename(name):
    if len(normal_path(name)) != 1:
        raise HTTPException(400,'Nome inválido.')
    return name


def vacant(fd,name):
    try:
        os.stat(name,dir_fd=fd,follow_symlinks=False)
    except FileNotFoundError:
        return
    raise HTTPException(409,'Já existe um item com esse nome.')


def erase(fd,name):
    if stat.S_ISDIR(os.stat(name,dir_fd=fd,follow_symlinks=False).st_mode):
        shutil.rmtree(name,dir_fd=fd)
    else:
        os.unlink(name,dir_fd=fd)


def copy_item(src,name,dst,target):
    info=os.stat(name,dir_fd=src,follow_symlinks=False)
    if stat.S_ISDIR(info.st_mode):
        os.mkdir(target,0o700,dir_fd=dst)
        try:
            with ExitStack() as stack:
                a=os.open(name,DIRECTORY,dir_fd=src)
                stack.callback(os.close,a)
                b=os.open(target,DIRECTORY,dir_fd=dst)
                stack.callback(os.close,b)
                for child in os.listdir(a):
                    copy_item(a,child,b,child)
        except Exception:
            erase(dst,target)
            raise
    elif stat.S_ISREG(info.st_mode):
        a=os.open(name,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=src)
        with os.fdopen(a,'rb') as inp:
            if not stat.S_ISREG(os.fstat(a).st_mode):
                raise HTTPException(400,'Tipo de arquivo incompatível.')
            b=os.open(target,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600,dir_fd=dst)
            try:
                with os.fdopen(b,'wb') as out:
                    shutil.copyfileobj(inp,out)
            except Exception:
                os.unlink(target,dir_fd=dst)
                raise
    else:
        raise HTTPException(400,'A cópia aceita pastas e arquivos regulares.')


BIN = '.saci-lixeira'

def trash_entries():
    try:
        with directory([BIN]) as fd:
            ids=os.listdir(fd)
    except HTTPException as exc:
        if exc.status_code==404:
            return []
        raise
    result=[]
    for key in ids:
        if len(key)!=32 or any(c not in '0123456789abcdef' for c in key):
            continue
        with directory([BIN,key]) as slot:
            try:
                source=origin(slot)
                info=os.stat('item',dir_fd=slot,follow_symlinks=False)
            except FileNotFoundError:
                continue
            row=entry('item','.Trash/'+key,info,slot)
            row.update(name=source.rsplit('/',1)[-1],trashedFrom=source.rpartition('/')[0])
            result.append(row)
    return result


def origin(slot):
    with os.fdopen(os.open('origem.json',os.O_RDONLY|os.O_NOFOLLOW,dir_fd=slot)) as file:
        return json.load(file)


def trash_action(path,restore):
    names=parts(path)
    if len(names)!=2 or names[0]!='.Trash' or len(names[1])!=32 or any(c not in '0123456789abcdef' for c in names[1]):
        raise HTTPException(400,'Entrada da lixeira inválida.')
    key=names[1]
    with directory([BIN,key]) as slot:
        if restore:
            source=normal_path(origin(slot))
            with directory(source[:-1]) as dst:
                vacant(dst,source[-1])
                os.rename('item',source[-1],src_dir_fd=slot,dst_dir_fd=dst)
        else:
            erase(slot,'item')
        os.unlink('origem.json',dir_fd=slot)
    with directory([BIN]) as fd:
        os.rmdir(key,dir_fd=fd)


@router.post('/operacoes')
def operate(op:Operation):
    if op.action=='empty':
        for row in trash_entries():
            trash_action(row['path'],False)
        return {'ok':True}
    if op.action=='restore' or (op.action=='remove' and op.path.startswith('.Trash/')):
        trash_action(op.path,op.action=='restore')
        return {'ok':True}
    src=normal_path(op.path)
    if op.action in ('mkdir','create'):
        name=filename(op.name)
        with directory(src) as fd:
            if op.action=='mkdir':
                os.mkdir(name,0o700,dir_fd=fd)
            else:
                with os.fdopen(os.open(name,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600,dir_fd=fd),'w',encoding='utf8') as file:
                    file.write(op.content)
        return {'ok':True}
    if not src:
        raise HTTPException(400,'A raiz do pajeWorkspace é protegida.')
    name=src[-1]
    with directory(src[:-1]) as fd:
        if op.action=='remove':
            erase(fd,name)
        elif op.action=='trash':
            key=uuid.uuid4().hex
            with directory([]) as home_fd:
                try: os.mkdir(BIN,0o700,dir_fd=home_fd)
                except FileExistsError: pass
            with directory([BIN]) as bin_fd:
                os.mkdir(key,0o700,dir_fd=bin_fd)
                try:
                    with directory([BIN,key]) as slot:
                        with os.fdopen(os.open('origem.json',os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600,dir_fd=slot),'w') as file:
                            json.dump(op.path,file)
                        os.rename(name,'item',src_dir_fd=fd,dst_dir_fd=slot)
                except Exception:
                    erase(bin_fd,key)
                    raise
        else:
            dest=src[:-1] if op.action=='rename' else normal_path(op.destination)
            target=filename(op.name) if op.action=='rename' else name
            if dest[:len(src)]==src:
                raise HTTPException(409,'Destino dentro da própria origem.')
            with directory(dest) as dst:
                if op.action=='copy' and src[:-1]==dest:
                    stem,ext=os.path.splitext(name)
                    target=f'{stem} (cópia){ext}'
                    index=2
                    while target in os.listdir(dst):
                        target=f'{stem} (cópia {index}){ext}'
                        index+=1
                if op.action!='copy' and dest==src[:-1] and target==name:
                    return {'ok':True}
                vacant(dst,target)
                if op.action=='copy':
                    copy_item(fd,name,dst,target)
                else:
                    os.rename(name,target,src_dir_fd=fd,dst_dir_fd=dst)
    return {'ok':True}

@router.get('/conteudo')
def content(path: str, model: bool = False):
    import base64
    names=normal_path(path)
    if not names:
        raise HTTPException(400,'Selecione um arquivo.')
    with directory(names[:-1]) as fd:
        source=os.open(names[-1],os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=fd)
        try:
            info = os.fstat(source)
            if not stat.S_ISREG(info.st_mode):
                raise HTTPException(400,'Selecione um arquivo regular.')
            if model and names[-1].lower().endswith(('.glb','.gltf')):
                if info.st_size > 3*1024*1024:
                    raise HTTPException(413, 'Modelo excede o limite da prévia.')
                with os.fdopen(source,'rb',closefd=False) as stream:
                    raw=stream.read(3*1024*1024+1)
                if len(raw)>3*1024*1024:
                    raise HTTPException(413, 'Modelo excede o limite da prévia.')
                mime='model/gltf-binary' if names[-1].lower().endswith('.glb') else 'model/gltf+json'
                return {'src':inline_media(raw,mime),'content':''}
            cache = media_cache(info)
            for name, mime in (('view.png','image/png'),('view.webm','video/webm'),('view.ogg','audio/ogg')):
                try:
                    with (cache/name).open('rb') as rendered:
                        data = rendered.read(3*1024*1024+1)
                except FileNotFoundError:
                    continue
                if len(data) <= 3*1024*1024:
                    return {'src':inline_media(data,mime),'mediaType':mime.split('/')[0],'playerPath':player_path(mime),'content':''}
            with os.fdopen(source,'rb',closefd=False) as file:
                data=file.read(3*1024*1024+1)
        finally:
            os.close(source)
    if len(data)>3*1024*1024:
        raise HTTPException(413,'A prévia aceita arquivos até 3 MiB.')
    for signature,mime in [(b'\x89PNG\r\n\x1a\n','image/png'),(b'\xff\xd8\xff','image/jpeg'),(b'GIF87a','image/gif'),(b'GIF89a','image/gif')]:
        if data.startswith(signature):
            return {'src':'data:'+mime+';base64,'+base64.b64encode(data).decode(),'content':''}
    mime = MEDIA_MIME.get(os.path.splitext(names[-1])[1].lower())
    if mime:
        return {'src':inline_media(data,mime),'mediaType':mime.split('/')[0],'playerPath':player_path(mime),'content':''}
    try:
        if b'\0' not in data:
            return {'content':data.decode('utf-8'),'src':None}
    except UnicodeDecodeError:
        pass
    raise HTTPException(415,'Este formato ainda não possui visualizador.')
