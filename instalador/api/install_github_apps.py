"""Verify essential packages before formatting and install selected apps on disk."""
from __future__ import annotations

import json
import shutil
import socket
import ssl
import sys
from pathlib import Path
from tempfile import mkdtemp
from urllib.error import HTTPError, URLError

import git_catalog
import tribo_registry as registry

PROFILE_MATCHERS = {
    'desktop': ('utilit', 'internet', 'notas', 'caderno', 'mail', 'keep', 'chat', 'suporte', 'texto'),
    'design': ('design', 'gráf', 'graf', 'vetor', 'vector', 'photo', 'inkscape', 'svgedit', 'drawio', 'stencil'),
    'video': ('vídeo', 'video', 'multim', 'editor', 'media', 'cinema'),
    'audio': ('áudio', 'audio', 'música', 'musica', 'som', 'beethoven', 'soundcraft'),
    'office': ('escrit', 'office', 'doc', 'wordcraft', 'gridcraft', 'deckcraft', 'pdfcraft', 'planilha'),
    'dev': ('desenvolv', 'dev', 'code', 'podman', 'dbgate', 'ide', 'git', 'pascal', 'logs'),
    'cad': ('3d', 'cad', 'engenh', 'solidcraft', 'lightcraft', 'model'),
    'gaming': ('game', 'gaming', 'jogo', 'entreten', 'emul'),
}
OBSOLETE = {'tribo-os--0994a33d769446219139ab86a46902b2', 'tribo-os--41abbdce7d3d41998fb20832fb757ef0'}


def prepare(root: Path, plan: dict) -> None:
    profiles = set((plan.get('welcome') or {}).get('app_profiles', ()))
    tokens = [token for profile in profiles for token in PROFILE_MATCHERS.get(profile, ())]
    print('Verificando o catálogo assinado do GitHub', flush=True)
    git_catalog.refresh(root)
    entries = git_catalog.entries(root)
    by_id = {item.get('id'): (mount, item) for mount, item in entries.items()}
    providers = {service: mount for mount, app in entries.items() for service in app.get('servicos', ())}
    driver_mounts = {mount for mount, app in entries.items()
                     if app.get('categoria', '').casefold() in {'driver', 'drivers'}}
    installed = set()

    def install(mount, visiting=frozenset()):
        if mount in driver_mounts:
            raise ValueError('Pacote fora dos perfis da instalação: ' + entries[mount]['nome'])
        if mount in installed:
            return
        if mount in visiting:
            raise ValueError('Dependência circular em ' + mount)
        app = entries[mount]
        for dep in app.get('dependencias', ()):
            if dep not in providers:
                raise ValueError('Dependência indisponível: ' + dep)
            install(providers[dep], visiting | {mount})
        registry.check_dependencies(root, app)
        print(f"  {app['nome']} {app['versao']} · baixando e verificando", flush=True)
        destination = Path(mkdtemp(prefix='.versao-', dir=root))
        try:
            git_catalog.unpack(mount, app, destination)
            destination.chmod(0o755)
            for member in destination.rglob('*'):
                member.chmod(0o755 if member.is_dir() else 0o644)
            (root / mount).symlink_to(destination.name)
        except BaseException:
            shutil.rmtree(destination)
            raise
        installed.add(mount)

    print('Baixando os aplicativos essenciais do GitHub', flush=True)
    for ident in registry.POLICY['essenciais']:
        if ident not in by_id:
            raise ValueError('Aplicativo essencial ausente do catálogo: ' + ident)
        mount, app = by_id[ident]
        if app.get('publicador') != 'tribo-os':
            raise ValueError('Publicador não autorizado para aplicativo essencial')
        install(mount)
    if profiles:
        print('Baixando os aplicativos dos perfis selecionados do GitHub', flush=True)
        for mount, app in entries.items():
            if mount in installed or mount in driver_mounts or app.get('tipo') != 'web' or app.get('id') in OBSOLETE:
                continue
            label = ' '.join(app.get(field, '') for field in ('nome', 'categoria', 'repositorio')).lower()
            if profiles != PROFILE_MATCHERS.keys() and not any(token in label for token in tokens):
                continue
            try:
                install(mount)
            except Exception as error:
                raise ValueError(f"Falha ao preparar {app['nome']}: {error}") from error
    (root / '.catalogo-git.json').chmod(0o644)
    print(f'{len(installed)} aplicativo(s) verificado(s) para a instalação.', flush=True)


def preparation_error(error: Exception) -> str:
    source = error.__cause__ or error
    if isinstance(source, HTTPError):
        return 'github'
    reason = source.reason if isinstance(source, URLError) else source
    if isinstance(reason, socket.gaierror):
        return 'dns'
    if isinstance(reason, ssl.SSLCertVerificationError):
        return 'certificate'
    if isinstance(source, (URLError, TimeoutError, ConnectionError)):
        return 'connection'
    return 'packages'


if __name__ == '__main__':
    try:
        plan = json.load(sys.stdin)
        prepare(Path(sys.argv[1]), plan)
    except Exception as error:
        print(f'Falha ao preparar os aplicativos do GitHub antes de alterar o disco: {error}', file=sys.stderr)
        print(f'TRIBO_PREPARE_ERROR={preparation_error(error)}', file=sys.stderr)
        raise SystemExit(12)
    finally:
        if sys.stdin.seekable():
            sys.stdin.seek(0)
