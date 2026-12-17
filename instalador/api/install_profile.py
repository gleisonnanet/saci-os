"""Apply the confirmed wizard settings to the extracted FreeBSD root."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

LOCALES = {'pt-BR': 'pt_BR.UTF-8', 'en-US': 'en_US.UTF-8', 'es-ES': 'es_ES.UTF-8'}



def ensure_no_mounts(directory):
    """Never traverse mounted filesystems when deleting technical configuration."""
    if directory.is_symlink() or not directory.is_dir() or os.path.ismount(directory):
        raise ValueError('Technical home is not an ordinary directory')
    for folder, dirs, _ in os.walk(directory, followlinks=False):
        for child in dirs:
            path = Path(folder)/child
            if not path.is_symlink() and os.path.ismount(path):
                raise ValueError('Mounted filesystem inside technical home: '+str(path))

def write_metadata(metadata, ids):
    # Atomic update so interrupted staging does not lose the recovery metadata.
    tmp = metadata.with_suffix('.new')
    tmp.write_text(json.dumps(ids))
    tmp.chmod(0o600)
    tmp.replace(metadata)

def stage_system(root, plan, ids, metadata):
    home = root/plan['account']['home'].lstrip('/')
    system, workspace = home/'system', home/'Workspace'
    if home.is_symlink() or workspace.is_symlink() or not workspace.is_dir():
        raise ValueError('Invalid preserved Workspace')
    ensure_no_mounts(system)
    if any(p.stat().st_uid != ids['uid'] for p in (system, workspace)):
        raise ValueError('Preserved account ownership changed')
    # Rename rather than delete until the new root and account are configured.
    quarantine = Path(tempfile.mkdtemp(prefix='.tribo-system-reset-', dir=root/'home'))
    ids['reset'] = {'backup': str(quarantine.relative_to(root)),
                    'system': str(system.relative_to(root))}
    write_metadata(metadata, ids)
    system.rename(quarantine/'system')

def finish_system(root, ids, metadata, rollback=False):
    reset = ids.get('reset')
    if not reset:
        return
    quarantine = root/reset['backup']
    system = root/reset['system']
    previous = quarantine/'system'
    if previous.exists():
        if rollback:
            if system.exists() or system.is_symlink():
                ensure_no_mounts(system)
                shutil.rmtree(system)
            previous.rename(system)
        else:
            ensure_no_mounts(previous)
            shutil.rmtree(previous)
    if quarantine.exists():
        quarantine.rmdir()
    ids.pop('reset')
    write_metadata(metadata, ids)


def preserved_ids(root, plan):
    """Plan ownership before replacing the root filesystem."""
    a = plan['account']
    if not (root/'etc/saci-desktop').is_file():
        raise ValueError('Preservation requires an installed Saci root')
    users = [line.split(':') for line in (root/'etc/master.passwd').read_text().splitlines() if ':' in line]
    prior = next((row for row in users if row[0] == a['username']), None)
    uid = a['uid'] if a['uid'] is not None else (int(prior[2]) if prior else None)
    reserved = {int(row[2]) for row in users if row[0] != a['username']}
    home = root/a['home'].lstrip('/')
    if home.is_symlink() or (home.exists() and not home.is_dir()):
        raise ValueError('Invalid preserved home path')
    if any(row[8] in (a['home'],a['home']+'/system') and row[0] != a['username'] for row in users):
        raise ValueError('Preserved home belongs to another account')
    if plan['disk']['mode'] == 'preserve_workspace':
        if prior is None or not home.is_dir():
            raise ValueError('Workspace-only preservation requires the existing account')
        system, workspace = home/'system', home/'Workspace'
        if any(p.is_symlink() or not p.is_dir() for p in (system, workspace)):
            raise ValueError('Existing Workspace and system directories required')
        if system.stat().st_uid != workspace.stat().st_uid:
            raise ValueError('Workspace and system ownership differs')
        ensure_no_mounts(system)
    if home.exists():
        owner = (home/'system').stat().st_uid if (home/'system').is_dir() and not (home/'system').is_symlink() else home.stat().st_uid
        if uid is not None and uid != owner:
            raise ValueError('UID does not match preserved home')
        uid = owner
    if uid is None:
        uid = next(i for i in range(1001, 60001) if i not in reserved)
    if not 1000 <= uid <= 60000 or uid in reserved:
        raise ValueError('UID conflicts with preserved account')
    old_groups = {g[0]:int(g[2]) for line in (root/'etc/group').read_text().splitlines()
                  if len(g := line.split(':')) >= 4 and g[2].isdigit()}
    gids = {}
    for group in [a['primary_group'], *a['extra_groups'].replace(',', ' ').split()]:
        if group in gids: continue
        gid = old_groups.get(group)
        if gid is None:
            gid = next(i for i in range(1001, 60001) if i not in old_groups.values() and i not in gids.values())
        gids[group] = gid
    return {'uid':uid, 'groups':gids}


def apply(root, plan, ids):
    account = plan['account']
    name = account['username']
    home = account['home']
    group = account['primary_group']
    def pw(*args, **kwargs):
        return subprocess.run(['chroot', str(root), '/usr/sbin/pw', *args],
                              check=True, **kwargs)
    groups = account['extra_groups'].replace(',', ' ').split()
    for g in dict.fromkeys([group, *groups]):
        if subprocess.run(['chroot', str(root), '/usr/sbin/pw', 'groupshow', '-n', g],
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode:
            pw('groupadd', '-n', g, *(['-g', str(ids['groups'][g])] if ids else []))
    dest = root / home.lstrip('/')
    system = dest/'system'
    workspace = dest/'Workspace'
    for directory in (dest, system, workspace):
        if directory.is_symlink() or (directory.exists() and not directory.is_dir()):
            raise ValueError('Invalid existing account directory')
    uid = ids['uid'] if ids else account['uid']
    if dest.exists():
        owner = (system if system.is_dir() else workspace if workspace.is_dir() else dest).stat().st_uid
        if owner < 1000 or (uid is not None and uid != owner):
            raise ValueError('UID does not match preserved home')
        uid = owner
    dest.mkdir(parents=True, exist_ok=True)
    args = ['useradd', '-n', name, '-c', account['full_name'], '-g', group,
            '-d', home+'/system', '-s', account['shell'], '-L', account['login_class'], '-h', '0']
    if uid is not None:
        args.extend(['-u', str(uid)])
    if groups:
        args.extend(['-G', ','.join(groups)])
    if not system.exists():
        args.append('-m')
    pw(*args, input=(plan.pop('password')+'\n').encode())
    memberships = {fields[0] for line in (root/'etc/group').read_text().splitlines()
                   if len(fields := line.split(':')) == 4 and name in fields[3].split(',')}
    if 'wheel' not in memberships or not (set(groups) - {group}).issubset(memberships):
        raise RuntimeError('The installed account is missing required group memberships')
    owner = system.stat()
    workspace.mkdir(mode=0o700,exist_ok=True)
    os.chown(workspace, owner.st_uid, owner.st_gid)
    os.chown(dest, owner.st_uid, owner.st_gid)
    dest.chmod(int(account['mode'] or '0750', 8))
    system.chmod(0o700)
    policy = root / 'usr/local/etc/doas.conf'
    policy.write_text('permit :wheel as root\n')
    policy.chmod(0o600)
    subprocess.run(['chroot', str(root), '/usr/local/bin/doas', '-C',
                    '/usr/local/etc/doas.conf'], check=True)
    sudoers_dir = root / 'usr/local/etc/sudoers.d'
    if (root / 'usr/local/sbin/visudo').is_file():
        sudoers_dir.mkdir(mode=0o750, parents=True, exist_ok=True)
        sudo_policy = sudoers_dir / 'tribo-wheel'
        sudo_policy.write_text('%wheel ALL=(ALL:ALL) ALL\n')
        sudo_policy.chmod(0o440)
        subprocess.run(['chroot', str(root), '/usr/local/sbin/visudo', '-cf',
                        '/usr/local/etc/sudoers.d/tribo-wheel'], check=True)
    workspace.chmod(0o700)

    def move_unique(source, target):
        # Never overwrite a preserved file. Merge directories without following links.
        if source.is_dir() and not source.is_symlink() and target.is_dir() and not target.is_symlink():
            for child in list(source.iterdir()):
                move_unique(child, target/child.name)
            source.rmdir()
        else:
            candidate=target
            index=1
            while os.path.lexists(candidate):
                candidate=target.with_name(target.name+'.preserved-'+str(index))
                index+=1
            source.rename(candidate)

    for child in list(dest.iterdir()):
        if child.name in ('system','Workspace'):
            continue
        if child.name=='pajeWorkspace' and child.is_dir() and not child.is_symlink():
            for item in list(child.iterdir()):
                move_unique(item,workspace/item.name)
            child.rmdir()
        else:
            move_unique(child,(system if child.name.startswith('.') else workspace)/child.name)
    folders = ('Desktop','Documents','Downloads','Music','Pictures','Projects','Videos','Books','Models3D')
    for folder in folders:
        directory=workspace/folder
        if directory.is_symlink() or (directory.exists() and not directory.is_dir()):
            raise ValueError('Invalid workspace folder '+folder)
        directory.mkdir(mode=0o700,exist_ok=True)
        os.chown(directory,owner.st_uid,owner.st_gid)
    for folder in ('.config','.cache','.local','.local/share','.local/state'):
        directory=system/folder
        if directory.is_symlink() or (directory.exists() and not directory.is_dir()):
            raise ValueError('Invalid technical directory '+folder)
        directory.mkdir(exist_ok=True,mode=0o700)
        os.chown(directory,owner.st_uid,owner.st_gid)
    # The XDG user-dirs standard accepts absolute paths. Technical HOME stays system/.
    userdirs=system/'.config/user-dirs.dirs'
    mapping={'DESKTOP':'Desktop','DOCUMENTS':'Documents','DOWNLOAD':'Downloads','MUSIC':'Music','PICTURES':'Pictures','VIDEOS':'Videos'}
    if userdirs.is_symlink():
        raise ValueError('Invalid XDG user directories file')
    if plan['disk']['mode'] != 'preserve' or not userdirs.exists():
        userdirs.write_text(''.join(f'XDG_{key}_DIR="{home}/Workspace/{value}"\n' for key,value in mapping.items()))
        os.chown(userdirs,owner.st_uid,owner.st_gid)
        userdirs.chmod(0o600)
    if account['locked']:
        pw('lock', name)
    # A locked account must not be logged in automatically.
    session = name
    if account['locked'] or account['shell'] == '/usr/sbin/nologin':
        session = '_sacigui'
        fallback = root/'home/_sacigui'
        fallback.mkdir(exist_ok=True)
        pw('useradd', '-n', session, '-d', '/home/_sacigui/system', '-m', '-s', '/usr/sbin/nologin', '-w', 'no')
        gui=(fallback/'system').stat()
        (fallback/'Workspace').mkdir(exist_ok=True,mode=0o700)
        os.chown(fallback/'Workspace',gui.st_uid,gui.st_gid)
        for folder in folders:
            target=fallback/'Workspace'/folder
            target.mkdir(exist_ok=True,mode=0o700)
            os.chown(target,gui.st_uid,gui.st_gid)
        os.chown(fallback,0,gui.st_gid)
        fallback.chmod(0o750)
    etc = root / 'etc'
    # The configured account is independent of the last interactive session.
    (root/'var/db/tribo-default-user').write_text(session+'\n')
    (etc/'saci-session-user').write_text(session+'\n')
    keyboard = account['keyboard']
    locale = LOCALES[plan['language']['locale']]
    with (etc/'rc.conf').open('a') as f:
        f.write(f'hostname="{account["hostname"]}"\nkeymap="{keyboard}"\n')
    zone = plan['location']['timezone']
    shutil.copyfile(root/'usr/share/zoneinfo'/zone, etc/'localtime')
    (root/'var/db/zoneinfo').write_text(zone+'\n')
    (etc/'saci-lang').write_text(locale+'\n')
    loader_conf = root / 'boot/loader.conf'
    if loader_conf.is_file():
        with loader_conf.open('a') as f:
            f.write(f'\ntribo_locale="{plan["language"]["locale"]}"\n')

    # Login environment for Bourne and C shells; kiosk sets LANG explicitly.
    with (etc/'profile').open('a') as f:
        f.write(f'\nexport LANG={locale}\n')
    with (etc/'csh.login').open('a') as f:
        f.write(f'\nsetenv LANG {locale}\n')
    xorg = root/'usr/local/etc/X11/xorg.conf.d'
    xorg.mkdir(parents=True, exist_ok=True)
    (xorg/'90-saci-keyboard.conf').write_text(
        'Section "InputClass"\n Identifier "Saci keyboard"\n MatchIsKeyboard "on"\n'
        f' Option "XkbLayout" "{keyboard}"\nEndSection\n')
    ui = root/'usr/local/share/saci-installer/ui'
    (ui/'desktop/preferences.json').write_text(json.dumps({'theme':plan['theme'],'locale':plan['language']['locale']}))
    (etc/'saci-setup.json').write_text(json.dumps(plan, ensure_ascii=False)+'\n')


if __name__ == '__main__':
    operation, root, metadata = sys.argv[1:]
    root, metadata = Path(root), Path(metadata)
    if operation in ('finalize', 'rollback'):
        if metadata.exists():
            finish_system(root, json.loads(metadata.read_text()), metadata, operation == 'rollback')
    else:
        plan = json.load(sys.stdin)
        if operation == 'preflight':
            write_metadata(metadata, preserved_ids(root, plan))
            sys.stdin.seek(0)  # Same anonymous descriptor is used for apply.
        elif operation == 'apply':
            ids = json.loads(metadata.read_text()) if metadata.exists() else {}
            if plan['disk']['mode'] == 'preserve_workspace':
                stage_system(root, plan, ids, metadata)
            apply(root, plan, ids)
        else:
            raise ValueError('Unknown installation operation')
