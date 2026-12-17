"""Offline PCI video selection for an installed FreeBSD amd64 target."""
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys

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
            if driver=='firmware':
                continue
            if kernel != manifest['kernel']:
                raise RuntimeError('ABI '+kernel)
            if driver=='nvidia-modeset':
                package('nvidia-driver')
            elif driver in ('qxl','vmware'):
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


def activate():
    if subprocess.run(['/bin/kenv','-q','tribo_video_basic'],stdout=subprocess.DEVNULL).returncode==0:
        return
    cards = json.loads(Path('/etc/tribo-video.json').read_text())
    # Recheck PCI addresses on each boot, including disks moved to another computer.
    report = subprocess.check_output(['/usr/sbin/pciconf','-l'],text=True)
    present = list(devices(report,{}))
    for card in cards:
        if not card['ready'] or not any(all(card[k]==p[k] for k in ('slot','vendor','device')) for p in present):
            continue
        driver = card['driver']
        if driver not in VENDORS.get(card['vendor'],()):
            if VIRTUAL.get((card['vendor'],card['device'])) != driver:
                print('Driver incompatível:',driver,file=sys.stderr)
            continue
        if driver in ('amdgpu','radeonkms','i915kms','nvidia-modeset'):
            subprocess.run(['/sbin/kldload','-n',driver],timeout=25)
    if Path('/dev/dri/card0').exists():
        print('kms')
    elif Path('/dev/nvidia0').exists():
        print('nvidia')
    elif len(cards)==1 and cards[0]['ready'] and any(
            v['driver']==cards[0]['driver'] and v['driver'] in ('vmware','qxl')
            and v['slot']==cards[0]['slot'] for v in present):
        print(cards[0]['driver'])
    else:
        for v in present:
            if v['driver'] in ('qxl','vmware') and Path(f"/usr/local/lib/xorg/modules/drivers/{v['driver']}_drv.so").is_file():
                print(v['driver'])
                break


if __name__=='__main__':
    if sys.argv[1]=='activate':
        activate()
    else:
        install(Path(sys.argv[1]),Path(sys.argv[2]))
