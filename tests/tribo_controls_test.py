"""PYTHONPATH=instalador/api python3 tests/tribo_controls_test.py"""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from fastapi import HTTPException
import paje_screen as screen
import tribo_controls as settings
import tribo_metrics as metrics

with TemporaryDirectory() as tmp:
    root=Path(tmp)
    sample=root/'log'
    sample.write_text('INFO: "GET /api/test?token=private HTTP/1.1" 500\nERROR password=secret\n(EE) display lost\n')
    assert settings.safe_lines(sample)==['500 GET /api/test','(EE) display lost']
    sample.write_text('x'*140000+'\n(WW) warning, (EE) error, (NI) not implemented\n(WW) real warning\n')
    assert settings.safe_lines(sample,'Xorg')==['(WW) real warning']
    sample.write_text('Module mmc/mmcsd failed to register: 17\n---<<BOOT>>---\n(EE) current\n')
    assert settings.safe_lines(sample,'Kernel')==['(EE) current']
    sample.write_text('[TriboApp] example INFO started\nINFO: "GET /api/example?secret=test HTTP/1.1" 200\n')
    assert settings.safe_lines(sample,'Módulos')==['[TriboApp] example INFO started']
    assert settings.safe_lines(sample,'API')==['200 GET /api/example']
    alias=root/'alias'
    alias.symlink_to(sample)
    assert not settings.safe_lines(alias)
    screen.GOP_REPORT=root/'gop.json'
    screen.LOADER_LOCAL=root/'loader.conf.local'
    board={'smbios.planar.product':'Test','smbios.bios.version':'1','smbios.bios.reldate':'today'}
    screen.GOP_REPORT.write_text(json.dumps(dict(board,modes=['800x600','1024x768'])))
    with patch.object(screen,'boot_resolution',return_value={'modo_boot':'1024x768'}),patch('subprocess.check_output',side_effect=lambda cmd,**k: board[cmd[-1]]):
        assert len(screen.firmware_limits())==2
        try:
            screen.set_firmware_limit('1920x1080')
            raise AssertionError('Unsupported mode')
        except HTTPException as e:
            assert e.status_code==422
        board['smbios.bios.version']='2'
        assert '1920x1080' in screen.firmware_limits()
    with patch.object(settings,'authorize'),patch.object(settings,'run') as cmd:
        try:
            settings.set_network(settings.Network(dns=['invalid']),None)
            raise AssertionError()
        except HTTPException as e:
            assert e.status_code==422
        cmd.assert_not_called()
with patch.object(metrics,'counters',side_effect=[(1,[1,0,0,0,1],100,80,100,20,0),(2,[3,0,0,0,3],200,150,100,20,0)]),patch.object(metrics,'processes',return_value=[]):
    data,_=metrics.sample()
    assert data['cpu']['cores']==[50] and data['network']['recv']==100
print('OK: logs, GOP, DNS, métricas')
