"""Run with PYTHONPATH=instalador/api python3 tests/boot_av.py"""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch,Mock
from fastapi import HTTPException
import tribo_av as av
import tribo_video as video

s = av.screen
report = 'HDMI-1 connected primary 1920x1080+0+0 (normal left right)\n EDID:\n  '+('aa'*16)+'\n   1920x1080 60.00*+\n   1280x720 60.00\n'
request = Mock()
request.client.host='127.0.0.1'
request.url.port=8000
request.headers={'origin':'http://127.0.0.1:8000'}
s.randr=Mock(return_value=report)
s.display=Mock()
av.schedule=Mock()
av.signature=lambda screens:'hardware'
av.subprocess.run=Mock()
with TemporaryDirectory() as root:
    av.boot=Path(root)/'boot'
    av.attempt=Path(root)/'attempt'
    s.saved=Path(root)/'profile'
    av.verified=Path(root)/'verified'
    def start():
        av.write(av.attempt,{})
        av.write(av.boot,{})
        return av.status(request)
    def denied(callback,code):
        try:callback()
        except HTTPException as e:assert e.status_code==code
        else:raise AssertionError('unexpected success')
    request.url.port=8445
    denied(lambda:av.status(request),403)
    request.url.port=8000
    first=start()
    assert first['left']==20 and first['token']==av.status(request)['token']
    denied(lambda:av.video(request,'wrong',True),409)
    s.randr.return_value=report.replace('aa','bb')
    denied(lambda:av.video(request,first['token'],True),409)
    s.randr.return_value=report
    assert av.video(request,first['token'],True)['stage']=='audio'
    old=s.saved.read_bytes()
    assert start()['stage']=='check-audio'
    assert not av.attempt.exists()
    s.randr.return_value=report.replace('aa','bb')
    other=start()
    with patch.object(av.time,'monotonic',return_value=av.read(av.boot)['deadline']+1):
        denied(lambda:av.video(request,other['token'],True),409)
    av.expire(other['token'])
    s.display.assert_called_once_with('1280x720','normal','60.00','HDMI-1')
    second=av.status(request)
    assert second['token']!=other['token']
    av.expire(other['token'])
    av.subprocess.run.assert_not_called()
    av.expire(second['token'])
    av.expire(second['token'])
    av.subprocess.run.assert_called_once_with(['/sbin/shutdown','-r','now'],check=True)
    assert av.status(request)['stage']=='basic' and s.saved.read_bytes()==old
    av.retry(request)
    assert av.status(request)['stage']=='done'
    s.randr.return_value='HDMI-1 disconnected\n'
    assert start()['stage']=='waiting'
    with patch.object(av.time,'monotonic',side_effect=[0,70]):
        av.watch()
    assert av.subprocess.run.call_count==2
    assert av.status(request)['stage']=='basic'
    av.subprocess.run.reset_mock()
    with patch.object(av.audio,'account'),patch.object(av.audio,'devices',return_value=[dict(kind='sink',name='hdmi')]),patch.object(av.audio,'session',return_value={}):
        denied(lambda:av.tone(request,'bad'),404)
        av.tone(request,'hdmi')
        args=av.subprocess.run.call_args
        assert '--device=hdmi' in args.args[0] and len(args.kwargs['input'])==72000
    av.subprocess.run.reset_mock()
    av.subprocess.run.return_value.returncode=1
    card=dict(vendor='1002',device='15dd',slot='vgapci0',ready=True,driver='i915kms')
    with patch.object(Path,'read_text',return_value=json.dumps([card])),patch.object(video.subprocess,'check_output',return_value='vgapci0 class=0x030000 vendor=0x1002 device=0x15dd'):
        video.activate()
        assert av.subprocess.run.call_count==1
print('OK: driver, video, timeout, recovery, profile, sound and local-only access')
