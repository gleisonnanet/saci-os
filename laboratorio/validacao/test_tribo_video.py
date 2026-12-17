"""Check the PCI selection of the exact drivers published with Tribo."""
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'instalador/api'))
from tribo_video import devices


class VideoProfiles(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = json.loads((ROOT/'instalador/pacotes-video/manifest.json').read_text())

    def choose(self, *pairs):
        report = '\n'.join(
            f'vgapci{i}@pci0:{i}:0:0: class=0x030000 rev=0xc8 hdr=0x00 '
            f'vendor=0x{vendor} device=0x{device} subvendor=0x1002 subdevice=0x15dd'
            for i,(vendor,device) in enumerate(pairs))
        return [c['driver'] for c in devices(report, self.catalog['pci'])]

    def test_hybrid(self):
        cards = [('8086','5912'),('10de','2503'),('1002','15dd')]
        drivers = ['i915kms','nvidia-modeset','amdgpu']
        for i, first in enumerate(cards):
            for j, second in enumerate(cards):
                with self.subTest(first=first,second=second):
                    self.assertEqual(self.choose(first,second),[drivers[i],drivers[j]])

    def test_virtual_and_unknown(self):
        self.assertEqual(self.choose(('15ad','0405'),('1b36','0100'),('ffff','1234')),
                         ['vmware','qxl','firmware'])
        self.assertEqual(self.choose(),[])

    def test_not_a_gpu(self):
        self.assertEqual(list(devices('audio class=0x040300 vendor=0x1002 device=0x15dd',self.catalog['pci'])),[])

    def test_matching_versions(self):
        p = self.catalog['packages']
        self.assertIn('.'+self.catalog['kernel'],p['drm-612-kmod']['version'])
        self.assertIn('gpu-firmware-amd-kmod-raven',p)
        self.assertEqual(p['nvidia-driver']['version'].split('_')[0],
                         p['nvidia-kmod']['version'].split('.'+self.catalog['kernel'])[0])


if __name__=='__main__':
    unittest.main()
