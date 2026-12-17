"""Teste isolado de RandR. Execute com PYTHONPATH=instalador/api python3 tests/tribo_monitores.py."""
import paje_screen as s
from unittest.mock import Mock
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pathlib import Path
import tempfile
temp = tempfile.TemporaryDirectory()
s.saved = Path(temp.name) / "test"
s.resize_kiosk=Mock()
def screen(name='HDMI-1',id='aa',pos=0):
 return f'{name} connected primary 1920x1080+{pos}+0 (normal left inverted right x axis y axis)\n\tEDID: \n\t\t{id*16}\n   1920x1080 60.00*+\n'
s.randr=Mock(return_value='HDMI-1 disconnected primary (normal left)')
assert not s.active_ports(s.recover_output())
s.randr.return_value=screen()
p=s.recover_output()
assert p[0]['id']
assert any('--preferred' in c.args for c in s.randr.call_args_list)
s.randr.reset_mock()
s.recover_output()
assert s.randr.call_count==1
s.randr.return_value=screen(id='bb')
assert s.recover_output()[0]['id']!=p[0]['id']
assert any('--preferred' in c.args for c in s.randr.call_args_list)
s.randr.return_value=screen()+screen('DP-1','cc',1920)
p=s.topology()
for layout,pos in [('right',['1080','0']),('below',['0','1920']),('mirror',['0','0'])]:
 plan=s.arrange(p,'HDMI-1','1920x1080','left','60.00','HDMI-1',layout)
 assert plan[1]['pos']==pos
 s.apply_layout(plan)
app=FastAPI()
app.include_router(s.router)
with TestClient(app) as client:
 assert len(client.get('/api/paje/tela').json()['telas'])==2
 assert client.post('/api/paje/tela/detectar').status_code==403
 s.local=lambda r:None
 t=client.post('/api/paje/tela/testar?modo=1920x1080&saida=DP-1&principal=HDMI-1').json()['teste']
 s.pending[2].cancel()
 s.restore(t)
 assert s.pending is None
print('OK')

# Retorno do mesmo monitor após ausência de sinal e perda de rotação.
import json
s.randr.return_value = screen()
profile = s.snapshot(s.topology())
profile[0]["orientacao"] = "left"
s.saved.write_text(json.dumps({"telas": profile}))
s.randr.return_value = "HDMI-1 disconnected primary (normal left)"
s.recover_output()
s.randr.reset_mock()
s.randr.return_value = screen()
s.recover_output()
assert any("left" in call.args for call in s.randr.call_args_list)
assert not any("--preferred" in call.args for call in s.randr.call_args_list)
s.randr.reset_mock()
s.randr.return_value = screen(id="bb")
s.recover_output()
assert not any("left" in call.args for call in s.randr.call_args_list)
print("OK: restauração por EDID e troca de monitor")
s.randr.return_value = screen().replace("   1920", "\tunderscan: on\n\tunderscan hborder: 38\n\tunderscan vborder: 22\n   1920")
s.apply_layout(s.snapshot(s.topology()))
assert any("underscan hborder" in call.args and "22" in call.args for call in s.randr.call_args_list)
print("OK: margens HDMI")

def tv(serial, h, v):
    props = f"\tunderscan: {'on' if h or v else 'off'}\n"
    for axis, value in [('h', h), ('v', v)]:
        props += f"\tunderscan {axis}border: {value} \n\t\trange: (0, 128)\n"
    return screen(id=serial).replace('   1920', props + '   1920')

with TestClient(app) as client:
    ids = []
    for serial, h, v in [('aa',38,22), ('bb',12,8)]:
        s.randr.return_value = tv(serial,0,0)
        item = s.topology()[0]
        ids.append(item['id'])
        url = '/api/paje/tela/testar'
        args = dict(modo='1920x1080', saida='HDMI-1', monitor=item['id'], margem_h=h, margem_v=v)
        assert client.post(url, params=args | dict(margem_v=129)).status_code == 422
        assert client.post(url, params=args | dict(monitor='wrong')).status_code == 422
        token = client.post(url,params=args).json()['teste']
        s.randr.return_value = tv(serial,h,v)
        assert client.post('/api/paje/tela/confirmar',params=dict(teste=token)).is_success
    assert [int(s.margin_profiles()[k]['h']) for k in ids] == [38,12]
    token = client.post(url,params=args | dict(margem_h=0,margem_v=0)).json()['teste']
    assert any('off' in call.args for call in s.randr.call_args_list)
    s.pending[2].cancel()
    s.restore(token)
    assert s.pending is None
print('OK: limites, duas TVs, zerar e reverter')
