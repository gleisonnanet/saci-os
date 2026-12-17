"""Terminal da conta gráfica. O tmux mantém o shell vivo após fechar a janela."""
import terminal_settings
import asyncio
import contextlib
import hashlib
import fcntl
import os
import pty
import pwd
import re
import shutil
import signal
import struct
import termios
from pathlib import Path


async def metadata(command):
    proc = await asyncio.create_subprocess_exec(*command, stdout=asyncio.subprocess.PIPE,
                                                 stderr=asyncio.subprocess.DEVNULL)
    data, _ = await proc.communicate()
    return data.decode(errors='replace').strip() if proc.returncode == 0 else ''


def workspace_folder(workspace, folder):
    if not isinstance(folder,str) or len(folder)>2048 or re.search(r'[\\\x00-\x1f]',folder):
        raise ValueError('Pasta inválida')
    target = workspace.resolve(strict=True)
    for part in folder.split('/') if folder else []:
        if not part or part.startswith(('.', '@')):
            raise ValueError('Pasta protegida')
        target = target / part
        if target.is_symlink() or not target.is_dir():
            raise ValueError('Pasta indisponível')
    return target


async def run(ws, name):
    if os.geteuid() == 0 or not re.fullmatch(r'[a-zA-Z0-9_-]{1,32}', name):
        await ws.close(code=1008)
        return
    account = pwd.getpwuid(os.getuid())
    home = Path(account.pw_dir)
    workspace = home.parent/'Workspace' if home.name == 'system' else home/'pajeWorkspace'
    start = workspace if workspace.is_dir() else home
    search_path = '/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin'
    tmux = shutil.which('tmux', path=search_path)
    target = 'paje-' + name
    project = ws.query_params.get('project')
    folder = ws.query_params.get('folder')
    if folder is not None:
        try:
            if project is not None:
                raise ValueError()
            start = workspace_folder(workspace, folder)
        except (ValueError, OSError):
            await ws.close(code=1008)
            return
        target = 'code-' + hashlib.sha256(folder.encode()).hexdigest()[:16] + '-' + name
    elif project is not None:
        if not re.fullmatch(r'[^\W\d_][\w -]{0,47}', project):
            await ws.close(code=1008)
            return
        projects = (workspace / 'Projects').resolve()
        start = (projects / project).resolve()
        if start.parent != projects or not start.is_dir():
            await ws.close(code=1008)
            return
        target = 'studio-' + hashlib.sha256(project.encode()).hexdigest()[:24] + '-' + name
    shell = '/bin/sh' 
    pid, fd = pty.fork()
    if pid == 0:
        try:
            # The tmux server must never retain the graphical bridge's listener.
            os.closerange(3, min(os.sysconf('SC_OPEN_MAX'),65536))
            os.chdir(start)
            env = {k: os.environ[k] for k in ('LANG','LC_ALL','PATH') if k in os.environ}
            env.update(PATH=search_path, HOME=str(home), WORKSPACE=str(workspace), XDG_CONFIG_HOME=str(home/'.config'), XDG_CACHE_HOME=str(home/'.cache'), XDG_DATA_HOME=str(home/'.local/share'), XDG_STATE_HOME=str(home/'.local/state'), USER=account.pw_name, LOGNAME=account.pw_name,
                       ENV=str(Path(__file__).resolve().parent/'terminal/profile.sh'), SHELL=shell, TERM='xterm-256color')
            argv = [tmux,'-f',str(Path(__file__).resolve().parent/'terminal/tmux.conf'),'-L','paje','new-session','-A','-s',target,'-c',str(start),shell] if tmux else [shell,'-i']
            os.execve(argv[0],argv,env)
        finally:
            os._exit(127)
    loop = asyncio.get_running_loop()
    ready = asyncio.Event()
    os.set_blocking(fd, False)
    loop.add_reader(fd, ready.set)

    async def output():
        while True:
            await ready.wait()
            try:
                data = os.read(fd, 32768)
            except BlockingIOError:
                ready.clear()
                continue
            except OSError:
                break
            if not data:
                break
            await ws.send_bytes(data)

    async def input_stream():
        while True:
            msg = await ws.receive_json()
            if msg.get('type') == 'resize':
                cols, rows = (max(2,min(500,int(msg[key]))) for key in ('cols','rows'))
                fcntl.ioctl(fd,termios.TIOCSWINSZ,struct.pack('HHHH',rows,cols,0,0))
            elif msg.get('type') in ('settings:get', 'settings:save'):
                try:
                    if msg['type'] == 'settings:get':
                        reply = await asyncio.to_thread(terminal_settings.snapshot, home)
                    else:
                        reply = await asyncio.to_thread(terminal_settings.save, home, account.pw_name, shell, msg)
                except (ValueError, OSError) as exc:
                    reply = dict(type='settings:error', message=str(exc))
                await ws.send_json(reply)
            elif msg.get('type') == 'input':
                data = msg['data'].encode()
                if len(data)>262144:
                    return
                while data:
                    try:
                        data = data[os.write(fd,data):]
                    except BlockingIOError:
                        await asyncio.sleep(.01)

    async def status():
        last = None
        git = shutil.which('git', path=search_path)
        while True:
            cwd = await metadata([tmux,'-L','paje','display-message','-p','-t','='+target+':','#{pane_current_path}']) if tmux else ''
            branch = await metadata([git,'-C',cwd,'symbolic-ref','--short','HEAD']) if git and cwd else ''
            if git and cwd and not branch:
                branch = await metadata([git, '-C', cwd, 'rev-parse', '--short', 'HEAD'])
            if (cwd,branch) != last:
                await ws.send_json(dict(cwd=cwd,home=str(start),branch=branch,persistent=bool(tmux),shell=Path(shell).name))
                last = cwd,branch
            await asyncio.sleep(2)

    tasks = [asyncio.create_task(f()) for f in (output,input_stream,status)]
    try:
        await asyncio.wait(tasks,return_when=asyncio.FIRST_COMPLETED)
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks,return_exceptions=True)
        loop.remove_reader(fd)
        os.close(fd)
        with contextlib.suppress(ProcessLookupError):
            os.kill(pid,signal.SIGHUP)
        await asyncio.to_thread(os.waitpid,pid,0)
