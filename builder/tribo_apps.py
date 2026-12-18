"""Materialize the reviewed GitHub release and signed catalog apps for the ISO."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import subprocess
import tarfile
import tempfile
import urllib.request
import zipfile

LOCK = Path(__file__).with_name('tribo-apps.lock.json')
API_DIR = Path(__file__).resolve().parent.parent / 'instalador/api'
CATALOG_SOURCE = API_DIR / 'catalog-source.json'


def _download_raw(repo, ref, relpath):
    url = f'https://raw.githubusercontent.com/{repo}/{ref}/{relpath}'
    req = urllib.request.Request(url, headers={'Cache-Control': 'no-cache'})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return resp.read()


def _load_registry(servidor_dir):
    spec = importlib.util.spec_from_file_location('tribo_registry', servidor_dir / 'tribo_registry.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _prepare_signed_webapps(cache, target, registry):
    """Verify the signed catalog and pack all web apps into target/webapps.tar."""
    source_cfg = json.loads(CATALOG_SOURCE.read_text())
    reg_repo = source_cfg['repository']
    key_sha256 = source_cfg.get('key_sha256', '')

    local_root = Path(__file__).resolve().parent.parent.parent / 'tribo-os'
    local_pub = local_root / 'registro-tribo/publicadores.json'
    if local_pub.is_file():
        pub_raw = local_pub.read_bytes()
    else:
        pub_raw = _download_raw(reg_repo, 'main', 'publicadores.json')
    pub_data = json.loads(pub_raw)
    if pub_data.get('versao') != 1 or not isinstance(pub_data.get('publicadores'), list):
        raise ValueError('Cadastro de publicadores inválido.')

    pkg_cache = cache / 'pacotes'
    pkg_cache.mkdir(parents=True, exist_ok=True)
    staging = target / 'webapps-staging'
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(parents=True)

    indexed = {}
    for record in pub_data['publicadores']:
        owner = record['github'].lower()
        cat_repo = record['catalogo']
        if owner == reg_repo.split('/')[0] and key_sha256:
            if hashlib.sha256(record['chave_publica'].encode()).hexdigest() != key_sha256:
                raise ValueError('Chave oficial divergente em publicadores.json')
        release = record.get('commit', 'main')

        local_cat_dir = local_root / cat_repo.split('/')[1]
        if (local_cat_dir / 'aplicativos.json').is_file() and (local_cat_dir / 'aplicativos.sig').is_file():
            manifest = (local_cat_dir / 'aplicativos.json').read_bytes()
            signature = (local_cat_dir / 'aplicativos.sig').read_bytes()
        else:
            manifest = _download_raw(cat_repo, release, 'aplicativos.json')
            signature = _download_raw(cat_repo, release, 'aplicativos.sig')

        with tempfile.TemporaryDirectory() as tmp:
            key = Path(tmp) / 'key.pem'
            sig = Path(tmp) / 'catalog.sig'
            key.write_text(record['chave_publica'])
            sig.write_bytes(signature)
            res = subprocess.run(
                ['openssl', 'dgst', '-sha256', '-verify', str(key), '-signature', str(sig)],
                input=manifest, capture_output=True, timeout=15
            )
            if res.returncode:
                raise ValueError('Assinatura do catálogo aplicativos.sig inválida.')

        catalog = json.loads(manifest)
        # Na ISO entram apenas os aplicativos essenciais do sistema operacional;
        # os demais ~25 apps ficam disponíveis sempre atualizados direto do GitHub via Loja.
        ESSENTIAL_REPOS = {'tribo-os/saci', 'tribo-os/configuracoes', 'tribo-os/discos', 'tribo-os/terminal', 'tribo-os/loja'}
        for app in catalog['apps']:
            if app.get('id') in ('tribo-os--0994a33d769446219139ab86a46902b2', 'tribo-os--41abbdce7d3d41998fb20832fb757ef0'):
                continue
            if app.get('repositorio', '').lower() not in ESSENTIAL_REPOS:
                continue
            fields = ('nome', 'categoria', 'descricao', 'versao', 'licenca', 'sha256')
            item = {k: app[k] for k in fields}
            item.update(publicador=owner, repositorio=app['repositorio'], commit=app['commit'])
            item.update({k: app[k] for k in ('id', 'uuid', 'tipo', 'servicos', 'dependencias', 'permissoes', 'entrada', 'modulo')})
            if app.get('icone') == 'icon.svg':
                item['icone'] = 'icon.svg'
            if 'mimeTypes' in app:
                item['mimeTypes'] = app['mimeTypes']
            registry.validate(item)
            mount = registry.mount_name(item)
            indexed[mount] = item

            if item['tipo'] == 'sistema':
                continue

            zip_name = f"{item['id']}-{item['sha256']}.zip"
            cached_zip = pkg_cache / zip_name
            if not (cached_zip.is_file() and hashlib.sha256(cached_zip.read_bytes()).hexdigest() == item['sha256']):
                local_zip = local_root / item['repositorio'].split('/')[1] / 'pacotes' / zip_name
                if local_zip.is_file() and hashlib.sha256(local_zip.read_bytes()).hexdigest() == item['sha256']:
                    shutil.copyfile(local_zip, cached_zip)
                else:
                    raw_zip = _download_raw(item['repositorio'], item['commit'], f'pacotes/{zip_name}')
                    if hashlib.sha256(raw_zip).hexdigest() != item['sha256']:
                        raise ValueError(f"SHA-256 divergente ao baixar {item['nome']}")
                    cached_zip.write_bytes(raw_zip)

            ver_dir_name = f".versao-{mount}-{item['sha256'][:12]}"
            dest = staging / ver_dir_name
            dest.mkdir(mode=0o755)
            with zipfile.ZipFile(cached_zip) as archive:
                for info in archive.infolist():
                    rel = PurePosixPath(info.filename)
                    if rel.is_absolute() or not rel.parts or any(p.startswith('.') for p in rel.parts) or stat.S_ISLNK(info.external_attr >> 16):
                        raise ValueError(f"Caminho inválido no pacote {item['nome']}: {info.filename}")
                    out_path = dest / rel
                    if info.is_dir():
                        out_path.mkdir(parents=True, exist_ok=True)
                    else:
                        out_path.parent.mkdir(parents=True, exist_ok=True)
                        with archive.open(info) as inp, out_path.open('wb') as out:
                            shutil.copyfileobj(inp, out)
            if not (dest / 'index.html').is_file() or not (dest / 'LICENSE').is_file():
                raise ValueError(f"Pacote {item['nome']} sem index.html ou LICENSE.")
            app_manifest = json.loads((dest / 'tribo.json').read_text())
            if any(app_manifest[k] != item[k] for k in ('id', 'uuid', 'versao', 'tipo', 'entrada', 'modulo', 'servicos', 'dependencias', 'permissoes')):
                raise ValueError(f"Manifesto divergente em {item['nome']}")
            (dest / '.origem-git.json').write_text(json.dumps(item, ensure_ascii=False))
            # Sincroniza arquivos atualizados dos apps essenciais locais (configuracoes e saci)
            if item['repositorio'].lower() == 'tribo-os/configuracoes':
                local_cfg = local_root / 'configuracoes'
                for rel_upd in ('index.html', 'settings.css', 'settings.js', 'modulos/themes-panel.js'):
                    src_upd = local_cfg / rel_upd
                    if src_upd.is_file():
                        shutil.copyfile(src_upd, dest / rel_upd)
            elif item['repositorio'].lower() == 'tribo-os/saci':
                src_arq = API_DIR / 'saci_files/servidor/arquivos.py'
                dst_arq = dest / 'servidor/arquivos.py'
                if src_arq.is_file() and dst_arq.parent.is_dir():
                    shutil.copyfile(src_arq, dst_arq)
            for p in dest.rglob('*'):
                p.chmod(0o755 if p.is_dir() else 0o644)
            (staging / mount).symlink_to(ver_dir_name)

    # Inclui o papel de parede animado padrão (floor796) já disponível para ativação (desativado por padrão)
    floor_app = local_root / 'floor796'
    if (floor_app / 'tribo.json').is_file() and (floor_app / 'wallpaper.json').is_file():
        app_data = json.loads((floor_app / 'tribo.json').read_text())
        item = {
            **app_data,
            'publicador': 'tribo-os',
            'repositorio': 'tribo-os/floor796',
            'commit': '0' * 40,
            'sha256': '0' * 64,
        }
        registry.validate(item)
        mount = registry.mount_name(item)
        if mount not in indexed:
            ver_dir_name = f".versao-{mount}-local"
            dest = staging / ver_dir_name
            shutil.copytree(floor_app, dest, ignore=shutil.ignore_patterns('.git', 'pacotes', '__pycache__'))
            (dest / '.origem-git.json').write_text(json.dumps(item, ensure_ascii=False))
            dest.chmod(0o755)
            for p in dest.rglob('*'):
                p.chmod(0o755 if p.is_dir() else 0o644)
            (staging / mount).symlink_to(ver_dir_name)
            indexed[mount] = item

    (staging / '.catalogo-git.json').write_text(json.dumps(indexed, ensure_ascii=False))
    (staging / '.catalogo-git.json').chmod(0o644)

    tar_path = target / 'webapps.tar'
    if shutil.which('zstd'):
        subprocess.run(
            ['tar', '--zstd', '--numeric-owner', '--owner=0', '--group=0', '-cf', str(tar_path), '-C', str(staging), '.'],
            check=True,
        )
    else:
        def _reset_owner(tarinfo):
            tarinfo.uid = 0
            tarinfo.gid = 0
            tarinfo.uname = 'root'
            tarinfo.gname = 'wheel'
            return tarinfo
        with tarfile.open(tar_path, 'w:gz', compresslevel=6) as tf:
            for entry in sorted(staging.iterdir()):
                tf.add(entry, arcname=entry.name, filter=_reset_owner)
    shutil.rmtree(staging)


def prepare(cache, target):
    cache.mkdir(parents=True, exist_ok=True)
    releases = json.loads(LOCK.read_text())
    for name in ('loja',):
        entry = releases[name]
        if entry['repositorio'] != 'tribo-os/' + name:
            raise ValueError(name)
        repo = cache / name
        if not repo.exists():
            subprocess.run(['git', 'clone', '--no-checkout', '--depth=1',
                            f'https://github.com/tribo-os/{name}.git', repo], check=True)
        git = ['git', '-C', repo]
        commit = entry['commit']
        if subprocess.run([*git, 'cat-file', '-e', commit + '^{commit}'], stderr=subprocess.DEVNULL).returncode:
            subprocess.run([*git, 'fetch', '--depth=1', 'origin', commit], check=True)
        filename = f"pacotes/{entry['id']}-{entry['sha256']}.zip"
        archive = target / (name + '.zip')
        with archive.open('wb') as out:
            subprocess.run([*git, 'show', commit + ':' + filename], stdout=out, check=True)
        if hashlib.sha256(archive.read_bytes()).hexdigest() != entry['sha256']:
            raise ValueError('Pacote divergente em ' + name)
        dest = target / name
        with zipfile.ZipFile(archive) as z:
            z.extractall(dest)
        if name == 'loja':
            shutil.move(dest / 'servidor', target / 'servidor')
            (target / 'loja-origem.json').write_text(json.dumps(entry))
        else:
            (dest / '.origem-git.json').write_text(json.dumps(entry))

    registry = _load_registry(API_DIR if (API_DIR / 'tribo_registry.py').is_file() else target / 'servidor')
    _prepare_signed_webapps(cache, target, registry)
