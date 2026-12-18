"""Instala aplicativos atualizados direto do GitHub conforme os perfis escolhidos no instalador."""
from __future__ import annotations

import hashlib
import json
import shutil
import stat
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path, PurePosixPath

CATALOG_SOURCE = Path('/usr/local/share/saci-installer/catalog-source.json')
EXCLUDED_IDS = {
    'tribo-os--0994a33d769446219139ab86a46902b2',  # Tupã (obsoleto)
    'tribo-os--41abbdce7d3d41998fb20832fb757ef0',  # Pausa (obsoleto)
}

# Mapeamento de perfis do instalador -> palavras-chave de categoria/nome/repositório do catálogo GitHub
PROFILE_MATCHERS: dict[str, tuple[str, ...]] = {
    'desktop': ('utilit', 'internet', 'notas', 'caderno', 'snappymail', 'mail', 'keep', 'chat', 'suporte', 'texto'),
    'design': ('design', 'gráf', 'graf', 'vetor', 'vector', 'photo', 'inkscape', 'svgedit', 'drawio', 'stencil', 'material', 'figcraft', 'designcraft'),
    'video': ('vídeo', 'video', 'multim', 'editor', 'media', 'cinema'),
    'audio': ('áudio', 'audio', 'música', 'musica', 'som', 'sound', 'beethoven', 'estúdio', 'estudio'),
    'office': ('escrit', 'office', 'doc', 'wordcraft', 'gridcraft', 'deckcraft', 'pdfcraft', 'planilha'),
    'dev': ('desenvolv', 'dev', 'code', 'podman', 'dbgate', 'ide', 'git', 'pascal', 'logs', 'jurupari', 'boitata'),
    'cad': ('3d', 'cad', 'engenh', 'solidcraft', 'lightcraft', 'cadcraft', 'model'),
    'gaming': ('game', 'gaming', 'jogo', 'entreten', 'emul'),
}


def _download_raw(repo: str, ref: str, relpath: str, timeout: int = 45) -> bytes:
    url = f'https://raw.githubusercontent.com/{repo}/{ref}/{relpath}'
    req = urllib.request.Request(url, headers={'Cache-Control': 'no-cache', 'User-Agent': 'TriboOS-Installer/1.0'})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def _matches_profiles(app: dict, profiles: list[str]) -> bool:
    hay = ' '.join([
        str(app.get('nome', '')),
        str(app.get('categoria', '')),
        str(app.get('descricao', '')),
        str(app.get('repositorio', '')),
    ]).lower()
    for prof in profiles:
        tokens = PROFILE_MATCHERS.get(prof, ())
        if any(tok in hay for tok in tokens):
            return True
    return False


def main() -> int:
    if len(sys.argv) < 2:
        return 0
    target = Path(sys.argv[1])
    setup_file = target / 'etc/saci-setup.json'
    if not setup_file.is_file():
        return 0

    try:
        plan = json.loads(setup_file.read_text(encoding='utf-8'))
    except Exception:
        return 0

    profiles = list((plan.get('welcome') or {}).get('app_profiles') or [])
    if not profiles:
        print('Nenhum perfil extra de aplicativos selecionado; apenas apps essenciais instalados.')
        return 0

    if not CATALOG_SOURCE.is_file():
        print('Aviso: catalog-source.json ausente; instalação online adiada para a Loja.')
        return 0

    apps_dir = target / 'usr/tribo/apps'
    apps_dir.mkdir(parents=True, exist_ok=True)
    cat_file = apps_dir / '.catalogo-git.json'
    indexed = {}
    if cat_file.is_file():
        try:
            indexed = json.loads(cat_file.read_text(encoding='utf-8'))
        except Exception:
            indexed = {}

    source_cfg = json.loads(CATALOG_SOURCE.read_text(encoding='utf-8'))
    reg_repo = source_cfg['repository']
    key_sha256 = source_cfg.get('key_sha256', '')

    print(f'Buscando última versão dos aplicativos no GitHub para os perfis: {", ".join(profiles)}...')
    try:
        pub_data = json.loads(_download_raw(reg_repo, 'main', 'publicadores.json', timeout=20))
    except Exception as exc:
        print(f'Sem conexão com o GitHub ({exc}) — os aplicativos podem ser instalados depois pela Loja.')
        return 0

    sys.path.insert(0, '/usr/local/share/saci-installer')
    try:
        import tribo_registry as registry
    except Exception as exc:
        print(f'Aviso: tribo_registry indisponível ({exc}).')
        return 0

    installed_count = 0
    for record in pub_data.get('publicadores', []):
        owner = record['github'].lower()
        cat_repo = record['catalogo']
        if owner == reg_repo.split('/')[0] and key_sha256:
            if hashlib.sha256(record['chave_publica'].encode()).hexdigest() != key_sha256:
                print('Aviso: chave pública divergente em publicadores.json; pulando.')
                continue
        release = record.get('commit', 'main')
        try:
            manifest = _download_raw(cat_repo, release, 'aplicativos.json', timeout=25)
            signature = _download_raw(cat_repo, release, 'aplicativos.sig', timeout=25)
        except Exception as exc:
            print(f'Aviso: falha ao baixar catálogo {cat_repo} ({exc}).')
            continue

        with tempfile.TemporaryDirectory() as tmp:
            key = Path(tmp) / 'key.pem'
            sig = Path(tmp) / 'catalog.sig'
            key.write_text(record['chave_publica'])
            sig.write_bytes(signature)
            res = subprocess.run(
                ['openssl', 'dgst', '-sha256', '-verify', str(key), '-signature', str(sig)],
                input=manifest, capture_output=True, timeout=15,
            )
            if res.returncode:
                print(f'Aviso: assinatura inválida em {cat_repo}; pulando.')
                continue

        catalog = json.loads(manifest)
        for app in catalog.get('apps', []):
            if app.get('tipo') == 'sistema' or app.get('id') in EXCLUDED_IDS:
                continue
            if not _matches_profiles(app, profiles):
                continue
            fields = ('nome', 'categoria', 'descricao', 'versao', 'licenca', 'sha256')
            item = {k: app[k] for k in fields}
            item.update(publicador=owner, repositorio=app['repositorio'], commit=app['commit'])
            item.update({k: app[k] for k in ('id', 'uuid', 'tipo', 'servicos', 'dependencias', 'permissoes', 'entrada', 'modulo')})
            if app.get('icone') == 'icon.svg':
                item['icone'] = 'icon.svg'
            if 'mimeTypes' in app:
                item['mimeTypes'] = app['mimeTypes']
            try:
                registry.validate(item)
                mount = registry.mount_name(item)
            except Exception:
                continue
            if mount in indexed:
                continue

            zip_name = f"{item['id']}-{item['sha256']}.zip"
            print(f"  ↓ Baixando {item['nome']} ({item['versao']}) do GitHub...")
            try:
                raw_zip = _download_raw(item['repositorio'], item['commit'], f'pacotes/{zip_name}', timeout=90)
                if hashlib.sha256(raw_zip).hexdigest() != item['sha256']:
                    print(f"  ! SHA-256 divergente em {item['nome']}; pulando.")
                    continue
                ver_dir_name = f".versao-{mount}-{item['sha256'][:12]}"
                dest = apps_dir / ver_dir_name
                if dest.exists():
                    shutil.rmtree(dest)
                dest.mkdir(mode=0o755)
                with tempfile.NamedTemporaryFile(suffix='.zip') as zf_tmp:
                    zf_tmp.write(raw_zip)
                    zf_tmp.flush()
                    with zipfile.ZipFile(zf_tmp.name) as archive:
                        for info in archive.infolist():
                            rel = PurePosixPath(info.filename)
                            if rel.is_absolute() or not rel.parts or any(p.startswith('.') for p in rel.parts) or stat.S_ISLNK(info.external_attr >> 16):
                                raise ValueError(f'Caminho inválido: {info.filename}')
                            out_path = dest / rel
                            if info.is_dir():
                                out_path.mkdir(parents=True, exist_ok=True)
                            else:
                                out_path.parent.mkdir(parents=True, exist_ok=True)
                                with archive.open(info) as inp, out_path.open('wb') as out:
                                    shutil.copyfileobj(inp, out)
                (dest / '.origem-git.json').write_text(json.dumps(item, ensure_ascii=False))
                for p in dest.rglob('*'):
                    p.chmod(0o755 if p.is_dir() else 0o644)
                link = apps_dir / mount
                if link.is_symlink() or link.exists():
                    link.unlink()
                link.symlink_to(ver_dir_name)
                indexed[mount] = item
                installed_count += 1
            except Exception as exc:
                print(f"  ! Falha ao instalar {item['nome']} ({exc}); disponível na Loja depois.")

    cat_file.write_text(json.dumps(indexed, ensure_ascii=False))
    cat_file.chmod(0o644)
    print(f'Instalação online via GitHub concluída: {installed_count} aplicativo(s) adicionado(s).')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
