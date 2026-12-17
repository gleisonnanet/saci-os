"""Local data-volume management. Only discovered non-system providers may be mounted."""
import json
import os
from pathlib import Path
import re
import pwd
import subprocess
import tempfile
import threading

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from typing import Literal

router = APIRouter(prefix='/api/volumes')
MEDIA = Path('/media/tribo')
DATABASE = Path('/var/db/tribo-volumes.json')
ORIGIN = 'http://127.0.0.1:8001'
NAME = re.compile(r'[a-zA-Z][a-zA-Z0-9]*')
FILESYSTEMS = {
    'msdosfs': ['/sbin/mount_msdosfs','-o','ro,nosuid,noexec'],
    'ufs': ['/sbin/mount','-t','ufs','-o','ro,nosuid,noexec'],
    'ext2fs': ['/sbin/mount','-t','ext2fs','-o','ro,nosuid,noexec'],
    'cd9660': ['/sbin/mount','-t','cd9660','-o','ro,nosuid,noexec'],
    'udf': ['/sbin/mount','-t','udf','-o','ro,nosuid,noexec'],
    'ntfs': ['/usr/local/bin/ntfs-3g','-o','ro,allow_other'],
    'exfat': ['/usr/local/sbin/mount.exfat','-o','ro,allow_other'],
    'apfs': ['/usr/local/bin/fsapfsmount','-X','allow_other'],
    'hfs': ['/usr/local/bin/fshfsmount','-X','allow_other'],
    'xfs': ['/usr/local/bin/fsxfsmount','-X','allow_other'],
    'befs': ['/usr/local/bin/befuse','-o','ro,allow_other'],
    'btrfs': ['/usr/local/bin/lklfuse','-o','type=btrfs,ro,allow_other'],
}
GPT_HINTS = {'apple-apfs':'apfs', 'apple-hfs':'hfs', 'beos-bfs':'befs',
             'freebsd-zfs':'zfs', 'solaris-zfs':'zfs'}
lock = threading.RLock()


def command(args, timeout=10):
    return subprocess.run(args, text=True, capture_output=True, timeout=timeout, check=False)


def config():
    try:
        return json.loads(DATABASE.read_text())
    except FileNotFoundError:
        return {}


def write_config(value):
    with tempfile.NamedTemporaryFile('w', dir=DATABASE.parent, delete=False) as stream:
        json.dump(value, stream, ensure_ascii=False)
        name=stream.name
    os.replace(name,DATABASE)


def mounted():
    result=command(['/sbin/mount','-p'])
    mounts={}
    for line in result.stdout.splitlines():
        fields=line.split()
        if len(fields)>=3:
            mounts[fields[0]]=fields[1]
    return mounts


def partitions():
    """Parse GEOM's structured provider records, preserving disk and UUID."""
    result=command(['/sbin/gpart','list'])
    disk=None
    provider=None
    rows=[]
    for line in result.stdout.splitlines():
        if line.startswith('Geom name:'):
            disk=line.split(':',1)[1].strip()
            provider=None
        elif line.strip()=='Consumers:':
            provider=None
        elif match:=re.match(r'^\d+\. Name: (\S+)',line):
            name=match[1]
            if disk and re.fullmatch(re.escape(disk)+r'(?:p|s)\d+',name):
                provider={'device':name,'disk':disk}
                rows.append(provider)
        elif provider and ':' in line:
            key,value=line.strip().split(':',1)
            if key in ('rawuuid','label','type','Mediasize'):
                provider[key]=value.strip()
    return rows


def raw_format(path):
    """Bounded read-only superblock identification for formats missing from fstyp."""
    try:
        fd=os.open(path,os.O_RDONLY|os.O_NONBLOCK)
        try:
            def read(offset,length=512):
                try:return os.pread(fd,length,offset)
                except OSError:return b''
            first=read(0,4096)
            if first[3:11]==b'EXFAT   ':return 'exfat'
            if first[3:11]==b'NTFS    ':return 'ntfs'
            if first[82:90]==b'FAT32   ' or first[54:62] in (b'FAT12   ',b'FAT16   '):return 'msdosfs'
            if first[:4]==b'XFSB':return 'xfs'
            if first[32:36]==b'NXSB':return 'apfs'
            if first[1024:1026] in (b'H+',b'HX'):return 'hfs'
            if first[1080:1082]==b'\x53\xef':
                compat=int.from_bytes(first[1116:1120],'little')
                incompat=int.from_bytes(first[1120:1124],'little')
                if incompat & (0x40|0x80|0x200):return 'ext4'
                return 'ext3' if compat & 4 else 'ext2'
            if read(65536,4096)[64:72]==b'_BHRfS_M':return 'btrfs'
            if read(32768,2048)[1:6]==b'CD001':return 'cd9660'
            for sector in range(16,32):
                signature=read(sector*2048,2048)[1:6]
                if signature in (b'NSR02',b'NSR03'):return 'udf'
        finally:os.close(fd)
    except OSError:pass
    return ''

def mtp_inventory(mounted_now):
    """MTP is not a GEOM disk. Expose only discovered devices and managed mounts."""
    executable=Path('/usr/local/bin/simple-mtpfs')
    if not executable.is_file():return []
    result=[]
    for target in mounted_now.values():
        if re.fullmatch(r'/media/tribo/mtp[1-9][0-9]{0,2}',target):
            name=Path(target).name
            result.append(dict(device=name,disk=name,id='',filesystem='mtp',format='mtp',supported=True,size=0,free=None,label='Telefone MTP',automount=False,mount=target,managed=True))
    # Do not open a second MTP session while an active FUSE mount is in use.
    if result:return result
    try:scan=command([str(executable),'--list-devices'],timeout=5)
    except (OSError,subprocess.SubprocessError):return []
    for line in scan.stdout.splitlines():
        match=re.match(r'^\s*([1-9][0-9]{0,2})\s*:\s*(.{1,160})\s*$',line)
        if match:
            device='mtp'+match[1]
            result.append(dict(device=device,disk=device,id='',filesystem='mtp',format='mtp',supported=True,size=0,free=None,label=match[2],automount=False,mount=None,managed=False))
    return result

def inventory():
    mounted_now=mounted()
    configured=config()
    parts=partitions()
    system={r['disk'] for r in parts if r.get('label') in ('saciroot','sacihome')}
    for row in parts:
        if mounted_now.get('/dev/'+row['device']) in ('/','/home','/boot') or (row.get('rawuuid') and mounted_now.get('/dev/gptid/'+row['rawuuid']) in ('/','/home','/boot')):
            system.add(row['disk'])
    disks=command(['/sbin/sysctl','-n','kern.disks']).stdout.split()
    providers=[r for r in parts if r['disk'] not in system]
    providers.extend({'device':d,'disk':d} for d in disks if NAME.fullmatch(d) and d not in system and not any(r['disk']==d for r in parts))
    result=[]
    for row in providers:
        device=row['device']
        if not NAME.fullmatch(device):
            continue
        path='/dev/'+device
        if not Path(path).exists():
            continue
        probe=command(['/usr/sbin/fstyp','-u','-l',path])
        fields=probe.stdout.strip().split(maxsplit=1) if probe.returncode==0 else []
        fs=fields[0] if fields else GPT_HINTS.get(row.get('type'),'')
        fslabel=fields[1].strip() if len(fields)>1 else ''
        if not fs:
            description=command(['/usr/bin/file','-bs',path]).stdout.lower()
            for signature,kind in [('apple file system','apfs'),('apfs','apfs'),('hfs plus','hfs'),('hfs+','hfs'),('xfs filesystem','xfs'),('btrfs','btrfs'),('udf filesystem','udf')]:
                if signature in description:
                    fs=kind
                    break
        fs={'hfsplus':'hfs','bfs':'befs'}.get(fs,fs)
        exact=raw_format(path) if not fs or fs=='ext2fs' else fs
        if exact:
            fs='ext2fs' if exact in ('ext2','ext3','ext4') else exact
        supported=fs in FILESYSTEMS and Path(FILESYSTEMS[fs][0]).is_file()
        uuid=row.get('rawuuid','')
        stable=uuid if re.fullmatch(r'[a-fA-F0-9-]{36}',uuid) and uuid!='00000000-0000-0000-0000-000000000000' else ''
        prefs=configured.get(stable,{}) if stable else {}
        target=str(MEDIA/device)
        mount=mounted_now.get(path) or (mounted_now.get('/dev/gptid/'+stable) if stable else None)
        if not mount and row.get('label') not in (None,'(null)'):
            mount=mounted_now.get('/dev/gpt/'+row['label'])
        # FUSE may use a different source string; recognize only our fixed mount point.
        if target in mounted_now.values():
            mount=target
        size=int(row.get('Mediasize','0').split()[0])
        free=None
        if mount:
            try:
                stat=os.statvfs(mount)
                size=stat.f_blocks*stat.f_frsize
                free=stat.f_bavail*stat.f_frsize
            except OSError:
                pass
        result.append(dict(device=device,disk=row['disk'],id=stable,filesystem=fs,format=exact or fs,supported=supported,size=size,free=free,
                           label=prefs.get('label') or fslabel or (row.get('label') if row.get('label') not in (None,'(null)') else '') or device,
                           automount=bool(prefs.get('automount')),mount=mount,managed=mount==target))
    return result+mtp_inventory(mounted_now)


def select(device):
    if not NAME.fullmatch(device):
        raise ValueError('Dispositivo inválido.')
    row=next((r for r in inventory() if r['device']==device),None)
    if not row:
        raise ValueError('Volume não encontrado ou protegido.')
    return row


def mount_volume(row):
    if row['mount']:
        return
    fs=row['filesystem']
    if not row.get('supported'):
        raise ValueError('Sistema de arquivos não suportado.')
    MEDIA.mkdir(mode=0o755,parents=True,exist_ok=True)
    if MEDIA.is_symlink():
        raise ValueError('Ponto de montagem inválido.')
    target=MEDIA/row['device']
    if target.is_symlink():
        raise ValueError('Ponto de montagem inválido.')
    target.mkdir(mode=0o755,exist_ok=True)
    if fs=='mtp':
        if not re.fullmatch(r'mtp[1-9][0-9]{0,2}',row['device']):raise ValueError('Dispositivo MTP inválido.')
        # Probe storage before attaching FUSE. Some Android devices identify
        # successfully but return no storage until the device authorizes access.
        # Never present such a device as mounted.
        try:
            probe=command(['/usr/local/bin/python3.12','/usr/local/share/saci-installer/mtp_driver.py',
                           json.dumps({'action':'storage','index':int(row['device'][3:])-1})],timeout=10)
            answer=json.loads(probe.stdout)
            if probe.returncode or not answer.get('ok') or not answer.get('data'):raise ValueError()
        except (ValueError,OSError,subprocess.SubprocessError):
            raise ValueError('Telefone identificado, mas não disponibilizou armazenamento MTP. Desbloqueie, reconecte o cabo e autorize a transferência de arquivos.')
        # Limited read-only mount. Phone writes are deliberately not enabled until
        # the real transfer workflow has been tested.
        account=pwd.getpwnam(Path('/etc/saci-session-user').read_text().strip())
        if account.pw_uid<1000 or account.pw_uid==65534:raise ValueError('Conta de desktop inválida.')
        options=f'ro,allow_other,default_permissions,uid={account.pw_uid},gid={account.pw_gid},umask=077'
        result=command(['/usr/local/bin/simple-mtpfs','--device',row['device'][3:],str(target),'-o',options],timeout=20)
    else:
        args=FILESYSTEMS[fs]
        result=command([*args,'/dev/'+row['device'],str(target)],timeout=20)
    if result.returncode:
        raise ValueError((result.stderr or result.stdout or 'Falha ao montar volume.').strip()[:300])


def auto_mount():
    with lock:
        for row in inventory():
            if row['id'] and row['automount'] and row['supported']:
                try: mount_volume(row)
                except (ValueError,OSError,subprocess.SubprocessError) as exc:
                    print(row['device'],exc,flush=True)


def authorize(request):
    if getattr(request.state,'tribo_app_read',False) and request.method=='GET':
        return
    if not Path('/etc/saci-desktop').is_file() or not request.client or request.client.host!='127.0.0.1' or request.headers.get('host')!='127.0.0.1:8000':
        raise HTTPException(403)
    if request.headers.get('origin')!=ORIGIN:
        raise HTTPException(403)


def reply(data, status=200):
    return JSONResponse(data,status_code=status,headers={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Credentials':'true','Vary':'Origin','Cache-Control':'no-store'})

@router.options('')
def preflight(request: Request):
    authorize(request)
    return JSONResponse({},headers={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Credentials':'true','Access-Control-Allow-Methods':'GET, POST','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin'})

@router.get('')
def list_volumes(request: Request):
    authorize(request)
    with lock:
        response = reply(inventory())
    # A missing optional provider must not turn a volume refresh into an HTTP error.
    from tribo_windows import available
    if available('discos'):
        response.headers['X-Tribo-Storage-Manager'] = 'discos'
        response.headers['Access-Control-Expose-Headers'] = 'X-Tribo-Storage-Manager'
    return response

class VolumeAction(BaseModel):
    action: Literal['mount','unmount','configure']
    device: str = Field(max_length=32)
    label: str = Field(default='',max_length=80)
    automount: bool = False

@router.post('')
def action(value: VolumeAction,request: Request):
    authorize(request)
    try:
        with lock:
            row=select(value.device)
            if value.action=='mount':
                mount_volume(row)
            elif value.action=='unmount':
                if not row['managed']:
                    raise ValueError('Este volume não foi montado pelo Tribo.')
                result=command(['/sbin/umount',row['mount']])
                if result.returncode:
                    raise ValueError(result.stderr.strip()[:300] or 'Volume ocupado.')
            else:
                if not row['id']:
                    raise ValueError('O volume precisa de um UUID estável para guardar preferências.')
                data=config()
                data[row['id']]={'label':value.label.strip(),'automount':value.automount}
                write_config(data)
            return reply(inventory())
    except (ValueError,OSError,subprocess.SubprocessError) as exc:
        return reply({'detail':str(exc)},422)

if __name__=='__main__':
    auto_mount()
