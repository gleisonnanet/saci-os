"""Preferências da conta gráfica, gravadas somente após validação no sh."""
import json
import os
import re
import shlex
import subprocess
import tempfile
from pathlib import Path

NAME = re.compile(r'[A-Za-z_][A-Za-z0-9_]*')
ALIAS = re.compile(r'[A-Za-z_][A-Za-z0-9_-]*')
REFERENCE = re.compile(r'\$([A-Za-z_][A-Za-z0-9_]*)|\$\{([A-Za-z_][A-Za-z0-9_]*)\}')
RESERVED = {'PATH', 'HOME', 'USER', 'LOGNAME', 'ZDOTDIR', 'ENV', 'SHELL', 'IFS', 'FPATH',
            'ZSH', 'TERM', 'PS1', 'PROMPT', 'RPROMPT', 'HISTFILE'}
PREFIX = '# paje-terminal-v1 '
BASE_PATH = '/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin'


def checked_value(value, known):
    if not isinstance(value, str) or len(value) > 4096:
        raise ValueError('Valor inválido ou longo demais.')
    literal = REFERENCE.sub('', value)
    if any(c in literal for c in '$\\"\x60') or any(ord(c) < 32 for c in value):
        raise ValueError('Use texto ou referências como $HOME e $CUDA_HOME.')
    for a, b in REFERENCE.findall(value):
        if (a or b) not in known:
            raise ValueError(f'Variável sem definição anterior: {a or b}.')
    return value


def format_exports(exports, paths):
    lines = [f'export {key}="{value}"' for key, value in exports.items()]
    if paths:
        lines.append('export PATH="' + ':'.join([*paths, '$PATH']) + '"')
    return '\n'.join(lines) + ('\n' if lines else '')


def parse_exports(text):
    if not isinstance(text, str) or len(text) > 65536:
        raise ValueError('Lista de exportações inválida.')
    exports, paths = {}, []
    seen_path = False
    for n, line in enumerate(text.splitlines(), 1):
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        m = re.fullmatch(r'export\s+([A-Za-z_][A-Za-z0-9_]*)=(?:"([^"]*)"|([^\s"\']+))', line)
        if not m or seen_path:
            raise ValueError(f'Linha {n}: use export NOME="valor" e deixe o PATH por último.')
        key, value = m[1], m[2] if m[2] is not None else m[3]
        if key == 'PATH':
            parts = value.split(':')
            if parts.pop() not in ('$PATH', '${PATH}'):
                raise ValueError('O PATH precisa terminar em $PATH.')
            paths, seen_path = parts, True
        elif key in exports:
            raise ValueError(f'Variável repetida: {key}.')
        else:
            exports[key] = value
    return exports, paths


def snapshot(home):
    file = home/'.config/paje/terminal/preferences.sh'
    if file.exists():
        with file.open() as stream:
            header = stream.readline()
        if not header.startswith(PREFIX):
            raise ValueError('Arquivo de preferências com formato desconhecido.')
        state = json.loads(header[len(PREFIX):])
    else:
        state = dict(exports={}, aliases={}, paths=[])
    return dict(type='settings', settings=state, advanced=format_exports(state['exports'], state['paths']))


def run_check(sh, args, env, script=None):
    try:
        result = subprocess.run([sh, *args], input=script, text=True, env=env,
                                capture_output=True, timeout=4)
    except subprocess.TimeoutExpired as exc:
        raise ValueError('O teste no sh excedeu o tempo limite.') from exc
    if result.returncode:
        raise ValueError(result.stderr.strip()[:500] or 'O sh recusou a configuração.')


def save(home, user, sh, request):
    if 'advanced' in request:
        exports, paths = parse_exports(request['advanced'])
        aliases = request.get('aliases', {})
    else:
        state = request.get('settings')
        if not isinstance(state, dict):
            raise ValueError('Configuração inválida.')
        exports, paths, aliases = (state.get(k) for k in ('exports', 'paths', 'aliases'))
    if not isinstance(exports, dict) or not isinstance(paths, list) or not isinstance(aliases, dict):
        raise ValueError('Confira os campos de variáveis, aliases e PATH.')
    if len(exports) + len(paths) + len(aliases) > 160:
        raise ValueError('Limite de 160 entradas por conta.')
    env = dict(HOME=str(home), USER=user, LOGNAME=user, PATH=BASE_PATH, LANG='C.UTF-8')
    known = dict(env)
    def expand(value):
        return REFERENCE.sub(lambda m: known[m[1] or m[2]], value)
    for key, value in exports.items():
        if not NAME.fullmatch(key) or key in RESERVED or key.startswith(('LD_', 'DYLD_')):
            raise ValueError(f'Nome de variável inválido ou reservado: {key}.')
        known[key] = expand(checked_value(value, known))
        if len(known[key]) > 8192:
            raise ValueError(f'Valor expandido muito longo: {key}.')
    resolved = set()
    for entry in paths:
        directory = expand(checked_value(entry, known))
        if not os.path.isabs(directory) or ':' in directory or not os.path.isdir(directory) or not os.access(directory, os.X_OK):
            raise ValueError(f'Diretório do PATH ausente ou inacessível: {entry}.')
        if directory in resolved:
            raise ValueError(f'Diretório repetido: {entry}.')
        resolved.add(directory)
    lines = [format_exports(exports, paths)]
    for key, command in aliases.items():
        if not ALIAS.fullmatch(key) or not isinstance(command, str) or not command.strip() or len(command) > 4096 or any(ord(c) < 32 for c in command):
            raise ValueError(f'Alias inválido: {key}.')
        run_check(sh, ['-n'], env, command+'\n')
        lines.append(f'alias {key}={shlex.quote(command)}\n')
    directory = home/'.config/paje/terminal'
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    state = dict(exports=exports, paths=paths, aliases=aliases)
    with tempfile.NamedTemporaryFile('w', dir=directory, delete=False) as f:
        candidate = Path(f.name)
    try:
        candidate.write_text(PREFIX+json.dumps(state, ensure_ascii=True)+'\n'+''.join(lines))
        run_check(sh, ['-n', str(candidate)], env)
        run_check(sh, ['-c', ' . "$1" && command -v sh >/dev/null', 'teste', str(candidate)], env)
        os.replace(candidate, directory/'preferences.sh')
    finally:
        candidate.unlink(missing_ok=True)
    return dict(type='settings', saved=True, settings=state, advanced=format_exports(exports, paths))
