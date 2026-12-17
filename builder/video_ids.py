"""Extract PCI IDs from the actual FreeBSD amd64 DRM drivers in this ISO."""
import re
import struct
import subprocess
import tempfile
from pathlib import Path


def supported(archive):
    result = {}
    with tempfile.TemporaryDirectory(dir=archive.parent) as tmp:
        for driver,vendor in (('amdgpu',0x1002),('radeonkms',0x1002),('i915kms',0x8086)):
            data = subprocess.check_output(['tar','xOf',archive,'/boot/modules/'+driver+'.ko'],stderr=subprocess.DEVNULL)
            ko = Path(tmp)/'driver.ko'
            ko.write_bytes(data)
            elf = subprocess.check_output(['readelf','-sW','-SW',ko],text=True)
            sym = re.search(r'\d+:\s+([\da-f]+)\s+(\d+) OBJECT\s+LOCAL\s+DEFAULT\s+(\d+) pciidlist\s*$',elf,re.M)
            if not sym:
                raise ValueError('Missing PCI table: '+driver)
            addr,size,idx = sym.groups()
            section = re.search(r'\[\s*'+idx+r'\]\s+\S+\s+PROGBITS\s+[\da-f]+\s+([\da-f]+)',elf)
            start = int(section[1],16)+int(addr,16)
            ids = set()
            for company,device in struct.iter_unpack('<II24x',data[start:start+int(size)]):
                if not company or device == 0xffffffff:
                    continue
                if company != vendor or not 0 < device <= 65535:
                    raise ValueError('Unknown PCI layout for '+driver)
                ids.add(f'{device:04x}')
            result[driver] = sorted(ids)
    return result
