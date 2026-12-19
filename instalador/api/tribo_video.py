"""Offline PCI video selection for an installed FreeBSD amd64 target."""
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import NamedTemporaryFile

VIDEO_PROFILE = Path('/etc/tribo-video.json')
NVIDIA_TRIAL = Path('/var/db/tribo-nvidia-trial.json')
QUARANTINE = Path('/var/db/tribo-xorg-quarantine')
PCI_KEYS = ('slot', 'vendor', 'device')

VENDORS = {'8086':('i915kms',), '1002':('amdgpu','radeonkms'), '10de':('nvidia-modeset',)}
VIRTUAL = {('15ad','0405'): 'vmware', ('1b36','0100'):'qxl'}


def devices(report, ids):
    for line in report.splitlines():
        if not re.search(r'\bclass=0x03[0-9a-fA-F]{4}\b',line):
            continue
        fields = dict(re.findall(r'\b(vendor|device)=0x([a-f0-9]{4})\b',line.lower()))
        if len(fields)!=2:
            continue
        vendor, device = fields['vendor'], fields['device']
        choices = [driver for driver in VENDORS.get(vendor,()) if device in ids.get(driver,())]
        driver = choices[0] if choices else VIRTUAL.get((vendor,device),'firmware')
        yield dict(slot=line.split()[0],vendor=vendor,device=device,driver=driver)


def firmware(card,root,packages):
    family = {'amdgpu':'amd','i915kms':'intel','radeonkms':'radeon'}[card['driver']]
    prefix = 'gpu-firmware-'+family+'-kmod-'
    candidates = {key for key in packages if key.startswith(prefix)}
    script = root/'usr/libexec/fwget'/('pci_video_'+family)
    wanted = set()
    if script.is_file():
        result = subprocess.run(['/bin/sh','-c',
            'addpkg(){ echo "$@"; }; log_verbose(){ :; }; . "$1"; "$2" "$3"',
            'fwget',str(script),script.name,'0x'+card['device']],capture_output=True,text=True,timeout=5)
        wanted = set(result.stdout.split()) & candidates
    if not wanted:
        return sorted(candidates)
    return sorted(wanted | {n+'-ip-discovery' for n in wanted if n+'-ip-discovery' in candidates})


def install(root, media):
    manifest = json.loads((media/'manifest.json').read_text())
    kernel = subprocess.check_output(['/usr/bin/uname','-K'],text=True).strip()
    cards = list(devices(subprocess.check_output(['/usr/sbin/pciconf','-l'],text=True),manifest['pci']))
    packages = manifest['packages']
    added = set()
    def package(name):
        if name in added:
            return
        def pkg(*args):
            return subprocess.run(['/usr/sbin/chroot',str(root),'/usr/local/sbin/pkg',*args],
                                  timeout=120,stdout=subprocess.DEVNULL).returncode == 0
        if not re.fullmatch(r'[a-zA-Z0-9_.+-]+',name):
            raise ValueError(name)
        if pkg('info','-e',name):
            added.add(name)
            return
        row = packages[name]
        for dep in row['deps']:
            package(dep)
        target = root/'var/tmp'/('tribo-'+name+'.pkg')
        try:
            shutil.copyfile(media/(name+'.pkg'),target)
            if not pkg('add','/var/tmp/'+target.name):
                raise RuntimeError(name)
        finally:
            target.unlink(missing_ok=True)
        added.add(name)
    for card in cards:
        driver = card['driver']
        card['ready'] = False
        print('Vídeo:',card['slot'],card['vendor'],card['device'],driver,flush=True)
        try:
            if driver in ('firmware', 'nvidia-modeset'):
                continue
            if kernel != manifest['kernel']:
                raise RuntimeError('ABI '+kernel)
            if driver in ('qxl','vmware'):
                package('xf86-video-'+driver)
            else:
                package('drm-612-kmod')
                for item in firmware(card,root,packages):
                    package(item)
            card['ready'] = True
        except (RuntimeError,ValueError,KeyError,OSError,subprocess.SubprocessError) as exc:
            card['error'] = str(exc)
            print('Vídeo básico preservado:',exc,flush=True)
    (root/'etc/tribo-video.json').write_text(json.dumps(cards,indent=2)+'\n')


def present_cards():
    return list(devices(subprocess.check_output(['/usr/sbin/pciconf', '-l'], text=True, timeout=5), {}))


def same_card(left, right):
    return all(left.get(key) == right.get(key) for key in PCI_KEYS)


def nvidia_target(cards, *, ready=False):
    present = present_cards()
    matches = [card for card in cards if card['driver'] == 'nvidia-modeset'
               and (not ready or card.get('ready')) and any(same_card(card, gpu) for gpu in present)]
    if len(matches) != 1:
        raise ValueError('A ativação requer uma única placa NVIDIA compatível identificada pelo PCI.')
    return matches[0]


def write_atomic(path, data, mode=0o600):
    with NamedTemporaryFile('w', dir=path.parent, delete=False) as temp:
        temporary = Path(temp.name)
        try:
            temp.write(data)
            temp.flush()
            temporary.chmod(mode)
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


def stage_nvidia():
    card = nvidia_target(json.loads(VIDEO_PROFILE.read_text()))
    write_atomic(NVIDIA_TRIAL, json.dumps({key: card[key] for key in PCI_KEYS}) + '\n')


def activate_nvidia_trial():
    claimed = NVIDIA_TRIAL.with_suffix('.started')
    NVIDIA_TRIAL.replace(claimed)
    try:
        target = json.loads(claimed.read_text())
    finally:
        claimed.unlink(missing_ok=True)
    cards = json.loads(VIDEO_PROFILE.read_text())
    card = nvidia_target(cards)
    if not same_card(card, target):
        raise ValueError('A placa NVIDIA mudou desde a instalação do pacote.')
    card['ready'] = True
    write_atomic(VIDEO_PROFILE, json.dumps(cards, indent=2) + '\n', 0o644)
    if QUARANTINE.exists():
        write_atomic(QUARANTINE, ''.join(mode + '\n' for mode in QUARANTINE.read_text().splitlines() if mode != 'nvidia'))
    activate('nvidia')


def nvidia_xorg_config():
    card = nvidia_target(json.loads(VIDEO_PROFILE.read_text()), ready=True)
    address = re.search(r'@pci(\d+):(\d+):(\d+):(\d+):$', card['slot'])
    if address is None:
        raise ValueError('Endereço PCI NVIDIA inválido.')
    domain, bus, device, function = map(int, address.groups())
    bus_id = f'{bus}@{domain}' if domain else str(bus)
    print(f'''Section "ServerFlags"
    Option "AutoAddGPU" "false"
    Option "AutoBindGPU" "false"
EndSection
Section "Device"
    Identifier "TriboNVIDIA"
    Driver "nvidia"
    BusID "PCI:{bus_id}:{device}:{function}"
EndSection
Section "Screen"
    Identifier "TriboScreen"
    Device "TriboNVIDIA"
EndSection''')


def activate(preferred=None):
    if subprocess.run(['/bin/kenv','-q','tribo_video_basic'],stdout=subprocess.DEVNULL).returncode==0:
        return
    cards = json.loads(VIDEO_PROFILE.read_text())
    try:
        blocked = set(QUARANTINE.read_text().splitlines())
    except FileNotFoundError:
        blocked = set()
    allowed = {'kms', 'nvidia', 'vmware', 'qxl'} - blocked
    if preferred is not None:
        allowed.intersection_update({preferred})
    else:
        try:
            last_good = Path('/var/db/tribo-xorg-last-good').read_text().strip()
        except FileNotFoundError:
            last_good = ''
        if last_good == 'nvidia':
            allowed.intersection_update({'nvidia'})
        else:
            allowed.discard('nvidia')
    # Recheck PCI addresses on each boot, including disks moved to another computer.
    present = present_cards()
    ready_modes = set()
    for card in cards:
        if not card['ready'] or not any(same_card(card, gpu) for gpu in present):
            continue
        driver = card['driver']
        mode = 'nvidia' if driver == 'nvidia-modeset' else driver if driver in ('qxl','vmware') else 'kms'
        if mode not in allowed:
            continue
        if driver not in VENDORS.get(card['vendor'],()) and VIRTUAL.get((card['vendor'],card['device'])) != driver:
            print('Driver incompatível:',driver,file=sys.stderr)
            continue
        ready_modes.add(mode)
        if driver in ('amdgpu','radeonkms','i915kms','nvidia-modeset'):
            subprocess.run(['/sbin/kldload','-n',driver], stdout=sys.stderr, timeout=25)
    if 'kms' in ready_modes and Path('/dev/dri/card0').exists():
        print('kms')
    elif 'nvidia' in ready_modes and Path('/dev/nvidia0').exists():
        print('nvidia')
    elif len(cards)==1 and cards[0]['ready'] and cards[0]['driver'] in allowed and any(
            v['driver']==cards[0]['driver'] and v['driver'] in ('vmware','qxl')
            and v['slot']==cards[0]['slot'] for v in present):
        print(cards[0]['driver'])


if __name__=='__main__':
    if sys.argv[1]=='activate':
        activate(*sys.argv[2:])
    elif sys.argv[1]=='nvidia-trial':
        activate_nvidia_trial()
    elif sys.argv[1]=='nvidia-xorg':
        nvidia_xorg_config()
    else:
        install(Path(sys.argv[1]),Path(sys.argv[2]))
