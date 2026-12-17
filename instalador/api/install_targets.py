"""Select whole internal disks from the live FreeBSD GEOM topology."""
import hashlib
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path


def output(*args):
    return subprocess.check_output(args, text=True, stderr=subprocess.DEVNULL)


def inventory():
    if Path('/etc/saci-desktop').exists():
        return []
    tree = ET.fromstring(output('/sbin/sysctl', '-b', 'kern.geom.confxml').rstrip('\0\n'))
    consumers = {}
    for cls in tree.findall('class'):
        for geom in cls.findall('geom'):
            for consumer in geom.findall('consumer'):
                upstream = consumer.find('provider')
                if upstream is not None:
                    consumers.setdefault(upstream.get('ref'), []).append((cls.findtext('name'), geom, consumer))

    def busy(provider):
        for kind, geom, consumer in consumers.get(provider.get('id'), []):
            if kind in ('PART', 'LABEL'):
                if any(busy(child) for child in geom.findall('provider')):
                    return True
            elif consumer.findtext('mode') != 'r0w0e0':
                return True
        return False

    disks = []
    for geom in tree.findall("./class[name='DISK']/geom"):
        name = geom.findtext('name', '')
        if not re.fullmatch(r'(?:ada|nda|nvd|vtbd|da)[0-9]+', name):
            continue
        if name.startswith('da'):
            # Only positively identified internal controllers; exclude USB installation media.
            path = output('/sbin/camcontrol', 'devlist', '-v')
            blocks = re.split(r'(?m)(?=^scbus\d+ on )', path)
            if not any(re.match(r'scbus\d+ on (?:mpr|mps|mfi|mrsas|virtio_scsi|vtscsi|ahc|ahd|isci)\d+', b)
                       and re.search(r'[(,]' + name + r'[,)]', b) for b in blocks):
                continue
        p = geom.find('provider')
        if p is None or busy(p):
            continue
        size = int(p.findtext('mediasize', '0'))
        if size < 16 * 1024**3:
            continue
        model = p.findtext('config/descr') or name
        serial = p.findtext('config/ident') or ''
        identity = hashlib.sha256(f'{name}|{p.get("id")}|{size}|{serial}|{model}'.encode()).hexdigest()
        disks.append(dict(name=name, model=model, size=size, identity=identity))
    return disks


if __name__ == '__main__':
    sys.exit(0 if any([d['name'], d['identity']] == sys.argv[1:] for d in inventory()) else 2)
