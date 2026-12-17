"""PYTHONPATH=instalador/api python3 tests/tribo_video_store.py"""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import store
import paje_screen as screen

cards = [
    dict(vendor='1002', device='15dd', driver='amdgpu'),
    dict(vendor='8086', device='0001', driver='i915kms'),
    dict(vendor='10de', device='0002', driver='nvidia-modeset')
]
for indices, expected in [((),set()), ((0,),{'drm'}), ((1,),{'drm'}), ((2,),{'nvidia'}), ((1,2),{'drm','nvidia'})]:
    report = '\n'.join('vgapci0 class=0x030000 vendor=0x{vendor} device=0x{device}'.format(**cards[i]) for i in indices)
    with patch.object(Path,'read_text',return_value=json.dumps(cards)), patch('subprocess.check_output',return_value=report):
        drivers = store.video_drivers()
    actual = {e['id'] for e in store.read_catalog(drivers)['componentes'] if e['categoria']=='drivers'}
    assert actual == expected
    assert store.compatible_video_package('nvidia-driver', drivers) == ('nvidia' in expected)
    assert store.compatible_video_package('drm-612-kmod', drivers) == ('drm' in expected)
    assert store.compatible_video_package('ffmpeg', drivers)
with TemporaryDirectory() as temp:
    screen.LOADER_LOCAL = Path(temp)/'loader.conf.local'
    screen.LOADER_LOCAL.write_text('test="YES"\n')
    for value in ['1280x720','1920x1080','auto']:
        screen.set_firmware_limit(value)
        assert screen.firmware_settings()['selecionado'] == value
    assert screen.LOADER_LOCAL.read_text() == 'test="YES"\n'
print('OK: Loja, PCI e preferência UEFI')
