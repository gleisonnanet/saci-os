"""Restricted local partition-management service.

The editor uses typed plans, never shell strings. Execution remains disabled unless
the administrator explicitly enables the validated service in the installed edition.
"""
from __future__ import annotations
import ctypes as C
import ctypes.util
from pathlib import Path
import grp
import hashlib
import hmac
import json
import os
import pwd
import re
import secrets
import threading
import time
import subprocess
from typing import Literal
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, SecretStr
import volumes

router=APIRouter(prefix='/api/partition-admin')
LOCK=threading.RLock()
ACTIVE=Path('/etc/tribo-partition-admin-enabled')
PLAN_TTL=180
DEVICE=re.compile(r'^(?:ada|da|vtbd|nda|nvd|mmcsd)\d{1,4}$')
PART=re.compile(r'^(?:ada|da|vtbd|nda|nvd|mmcsd)\d{1,4}[ps]\d{1,4}$')
SIZES={'UFS':'freebsd-ufs','FAT32':'ms-basic-data','NTFS':'ms-basic-data'}
MBR={'FAT32':'fat32','NTFS':'ntfs'}
TOOL={'UFS':['/sbin/newfs','-U'],'FAT32':['/sbin/newfs_msdos','-F','32'],'NTFS':['/usr/local/sbin/mkntfs','-Q']}
plans={}
last_auth=0.0

class Spec(BaseModel):
    disk: str=Field(max_length=32)
    operation: Literal['create_table','create_partition','format','resize','delete']
    partition: str=Field(default='',max_length=32)
    start: int=Field(default=0,ge=0,le=2**53-1)
    size: int=Field(default=0,ge=0,le=2**53-1) # sectors
    scheme: Literal['GPT','MBR']='GPT'
    format: Literal['UFS','FAT32','NTFS']='UFS'

class Apply(BaseModel):
    plan: str=Field(max_length=64)
    confirm: str=Field(max_length=32)
    password: SecretStr

def run(args, timeout=10):
    result=subprocess.run(args,capture_output=True,text=True,timeout=timeout,check=False,
                          env={'PATH':'/sbin:/bin:/usr/sbin:/usr/bin:/usr/local/sbin:/usr/local/bin','LANG':'C'})
    if result.returncode:
        raise ValueError((result.stderr or result.stdout or 'Falha na ferramenta do sistema.').strip()[:400])
    return result.stdout

def optional(args):
    try:return run(args)
    except (ValueError,OSError,subprocess.SubprocessError):return ''

def disk_properties(name):
    text=run(['/sbin/geom','disk','list',name])
    fields={}
    for line in text.splitlines():
        if ':' in line:
            k,v=line.strip().split(':',1);fields[k.lower()]=v.strip()
    return fields

def partition_layout(text):
    rows=[];scheme=''
    for line in text.splitlines():
        f=line.split()
        if len(f)>=5 and f[0]=='=>':scheme=f[4]
        elif len(f)>=3 and f[0].isdigit() and f[1].isdigit():
            rows.append({'start':int(f[0]),'length':int(f[1]),'device':f[2],'type':f[3] if len(f)>3 else ''})
    return scheme,rows

def snapshot(disk):
    if not DEVICE.fullmatch(disk):raise ValueError('Dispositivo não permitido.')
    disks=run(['/sbin/sysctl','-n','kern.disks']).split()
    if disk not in disks:raise ValueError('Disco não encontrado.')
    props=disk_properties(disk)
    serial=props.get('ident','')
    if not serial or serial=='(null)':raise ValueError('O disco não tem identidade persistente suficiente.')
    sector=int(props.get('sectorsize','0').split()[0])
    capacity=int(props.get('mediasize','0').split()[0])
    if sector not in (512,1024,2048,4096,8192) or not capacity:raise ValueError('Geometria desconhecida.')
    members=[r for r in volumes.partitions() if r['disk']==disk]
    # The root/home of this edition have fixed GPT labels. Never operate on their physical disk.
    if any(r.get('label') in ('saciroot','sacihome') for r in members):raise ValueError('Disco do sistema protegido.')
    # Use the curated external inventory; it excludes the installed system.
    rows=[r for r in volumes.inventory() if r['disk']==disk]
    if not rows:raise ValueError('Disco protegido ou não reconhecido.')
    if any(r.get('mount') for r in rows):raise ValueError('Desmonte todos os volumes deste disco antes de editar.')
    # Guard aliases and direct providers as well.
    sources={'/dev/'+disk}
    for p in members:
        sources.add('/dev/'+p['device'])
        if p.get('rawuuid'):sources.add('/dev/gptid/'+p['rawuuid'])
        if p.get('label') not in (None,'(null)'):sources.add('/dev/gpt/'+p['label'])
    data=run(['/sbin/mount','-p'])
    for line in data.splitlines():
        f=line.split()
        if len(f)>1 and f[0] in sources:raise ValueError('Disco em uso.')
    # Fail closed for active physical providers, including device consumers that
    # do not appear in mount(8): swap, encrypted volumes, pools, etc.
    if not re.fullmatch(r'r0w0e0',props.get('mode','')):
        raise ValueError('Disco em uso ou estado GEOM desconhecido.')
    layout=optional(['/sbin/gpart','show','-p',disk])
    scheme,segments=partition_layout(layout)
    return {'disk':disk,'serial':serial,'sector':sector,'capacity':capacity,'scheme':scheme,'segments':segments,
            'members':members,'volumes':rows,'rdev':os.stat('/dev/'+disk).st_rdev}

def fingerprint(snap):
    return hashlib.sha256(json.dumps(snap,sort_keys=True,default=str).encode()).hexdigest()

def commands(spec,snap):
    disk=spec.disk;segments=snap['segments'];scheme=snap['scheme'];sector=snap['sector']
    if spec.operation=='create_table':
        if scheme or segments or any(p.get('filesystem') for p in snap['volumes']):raise ValueError('Criação permitida somente em disco sem sistema de arquivos e sem tabela.')
        return [],[['/sbin/gpart','create','-s',spec.scheme,disk]]
    if scheme not in ('GPT','MBR'):raise ValueError('Tabela existente não suportada para edição.')
    if spec.operation=='create_partition':
        typ=(SIZES if scheme=='GPT' else MBR).get(spec.format)
        if not typ:raise ValueError('Tipo incompatível com a tabela.')
        region=next((r for r in segments if r['device']=='-' and r['start']<=spec.start and spec.start+spec.size<=r['start']+r['length']),None)
        if not region or spec.size*sector<16*1024**2 or spec.start*sector%(1024**2):raise ValueError('Espaço livre insuficiente ou desalinhado.')
        return [],[['/sbin/gpart','add','-t',typ,'-b',str(spec.start),'-s',str(spec.size),disk]]
    if not PART.fullmatch(spec.partition) or not spec.partition.startswith(disk+('p' if scheme=='GPT' else 's')):raise ValueError('Partição inválida.')
    p=next((r for r in segments if r['device']==spec.partition),None)
    meta=next((r for r in snap['volumes'] if r['device']==spec.partition),None)
    if not p or not meta or meta.get('mount'):raise ValueError('Partição não disponível.')
    index=str(int(re.search(r'[ps](\d+)$',spec.partition)[1]))
    device='/dev/'+spec.partition
    if spec.operation=='delete':
        return [],[['/sbin/gpart','delete','-i',index,disk]]
    if spec.operation=='format':
        expected=(SIZES if scheme=='GPT' else MBR).get(spec.format)
        if not expected or p['type']!=expected:raise ValueError('Tipo da partição incompatível com o formato solicitado.')
        if p['length']*sector<16*1024**2:raise ValueError('Partição muito pequena.')
        return [],[[*TOOL[spec.format],device]]
    if spec.operation=='resize':
        if meta['filesystem']!='ufs' or scheme!='GPT':raise ValueError('Expansão atualmente limitada a UFS em GPT.')
        next_free=next((r for r in segments if r['device']=='-' and r['start']==p['start']+p['length']),None)
        if not next_free or spec.size<=p['length'] or spec.size>p['length']+next_free['length']:raise ValueError('Expansão excede os setores livres contíguos.')
        return [['/sbin/fsck_ufs','-n',device]],[['/sbin/gpart','resize','-i',index,'-s',str(spec.size),disk],['/sbin/growfs','-y',device]]
    raise ValueError('Operação desconhecida.')

def authenticate(password, account=None):
    """Authenticate the actual configured desktop administrator through FreeBSD PAM."""
    global last_auth
    now=time.monotonic()
    if now-last_auth<2:raise ValueError('Aguarde antes de tentar novamente.')
    last_auth=now
    if not password or len(password)>1024 or '\x00' in password: return False
    if account is None:
        account=json.loads(Path('/etc/saci-setup.json').read_text())['account']['username']
    try:
        user=pwd.getpwnam(account)
    except KeyError:
        return False
    wheel=grp.getgrnam('wheel')
    if user.pw_uid<1000 or user.pw_uid==65534 or not (user.pw_gid==wheel.gr_gid or account in wheel.gr_mem):return False
    return verify_password(account,password)


def verify_password(account,password):
    if not password or len(password)>1024 or "\x00" in password:
        return False
    class Message(C.Structure):_fields_=[('msg_style',C.c_int),('msg',C.c_char_p)]
    class Response(C.Structure):_fields_=[('resp',C.c_void_p),('resp_retcode',C.c_int)]
    CALLBACK=C.CFUNCTYPE(C.c_int,C.c_int,C.POINTER(C.POINTER(Message)),C.POINTER(C.POINTER(Response)),C.c_void_p)
    libc=C.CDLL(None);libc.calloc.argtypes=[C.c_size_t,C.c_size_t];libc.calloc.restype=C.c_void_p
    libc.strdup.argtypes=[C.c_char_p];libc.strdup.restype=C.c_void_p
    libc.free.argtypes=[C.c_void_p];libc.free.restype=None
    @CALLBACK
    def conversation(count,messages,output,unused):
        if count<1 or count>16:return 6
        memory=libc.calloc(count,C.sizeof(Response))
        if not memory:return 5
        rows=C.cast(memory,C.POINTER(Response))
        for i in range(count):
            style=messages[i].contents.msg_style
            if style in (1,2):
                rows[i].resp=libc.strdup(password.encode() if style==1 else account.encode())
                if not rows[i].resp:
                    for j in range(i):libc.free(rows[j].resp)
                    libc.free(memory);return 5
            elif style not in (3,4):
                for j in range(i):libc.free(rows[j].resp)
                libc.free(memory);return 6
        output[0]=rows;return 0
    class Conversation(C.Structure):_fields_=[('conv',CALLBACK),('appdata_ptr',C.c_void_p)]
    pam=C.CDLL(ctypes.util.find_library('pam') or 'libpam.so')
    pam.pam_start.argtypes=[C.c_char_p,C.c_char_p,C.POINTER(Conversation),C.POINTER(C.c_void_p)]
    pam.pam_authenticate.argtypes=[C.c_void_p,C.c_int];pam.pam_acct_mgmt.argtypes=[C.c_void_p,C.c_int];pam.pam_end.argtypes=[C.c_void_p,C.c_int]
    handle=C.c_void_p();conv=Conversation(conversation,None)
    status=pam.pam_start(b'login',account.encode(),C.byref(conv),C.byref(handle))
    if status:return False
    try:
        status=pam.pam_authenticate(handle,0)
        if status:return False
        status=pam.pam_acct_mgmt(handle,0)
        return status==0
    finally:pam.pam_end(handle,status)

def enabled():
    # This file must be root-owned and may only be added after hardware tests.
    try:
        info=ACTIVE.lstat()
        return ACTIVE.is_file() and not ACTIVE.is_symlink() and info.st_uid==0 and not info.st_mode&0o022
    except OSError:return False

@router.get('/capabilities')
def capabilities(request:Request):
    volumes.authorize(request)
    return volumes.reply({'write_enabled':enabled(),'schemes':['GPT','MBR'],'formats':list(TOOL)})

@router.options('/{endpoint}')
def preflight(endpoint:str,request:Request):
    if endpoint not in ('plan','apply','capabilities'):raise HTTPException(404)
    return volumes.preflight(request)

@router.post('/plan')
def plan(spec:Spec,request:Request):
    volumes.authorize(request)
    try:
        with LOCK:
            snap=snapshot(spec.disk);checks,actions=commands(spec,snap)
            token=secrets.token_urlsafe(24);now=time.monotonic()
            for k in list(plans):
                if plans[k]['expires']<now:del plans[k]
            if len(plans)>=32:raise ValueError('Muitas operações aguardando confirmação.')
            plans[token]={'expires':now+PLAN_TTL,'spec':spec,'fingerprint':fingerprint(snap)}
            return volumes.reply({'plan':token,'disk':spec.disk,'serial':snap['serial'],'preflight':checks,'operations':actions,'write_enabled':enabled()})
    except (ValueError,OSError,subprocess.SubprocessError) as e:return volumes.reply({'detail':str(e)},422)

@router.post('/apply')
def apply(value:Apply,request:Request):
    volumes.authorize(request)
    if not enabled():return volumes.reply({'detail':'Execução ainda não validada nesta edição.'},403)
    try:
        with LOCK:
            item=plans.pop(value.plan,None)
            if not item or item['expires']<time.monotonic():raise ValueError('Plano expirado.')
            spec=item['spec']
            if not hmac.compare_digest(value.confirm,spec.disk):raise ValueError('Identificação do disco divergente.')
            if not authenticate(value.password.get_secret_value()):return volumes.reply({'detail':'Autenticação administrativa não aprovada.'},403)
            snap=snapshot(spec.disk)
            if fingerprint(snap)!=item['fingerprint']:raise ValueError('O disco mudou. Gere um novo plano.')
            checks,actions=commands(spec,snap)
            for args in checks:run(args,timeout=120)
            for args in actions:run(args,timeout=180)
            return volumes.reply({'ok':True})
    except (ValueError,OSError,subprocess.SubprocessError) as e:return volumes.reply({'detail':str(e)},422)
