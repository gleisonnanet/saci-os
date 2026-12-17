import sys,tempfile,os,json,asyncio,base64
from pathlib import Path
base=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(base/'instalador/api'))
import webapps as w,tribo_controls as controls,paje_screen,domain_modules as dm
from fastapi import HTTPException,FastAPI
from fastapi.testclient import TestClient
from starlette.responses import JSONResponse
from unittest.mock import patch
repos=base.parent/'tribo-os'
sys.path.insert(0,str(base/'instalador/api/saci_files'))
from servidor import arquivos,media
with tempfile.TemporaryDirectory() as d:
 root=Path(d)
 w.INSTALLED=root
 w.UI=base/'web'
 controls.profile=lambda:root/'prefs.json'
 controls.profiles=root
 paje_screen.local=lambda _:None
 for r in ('boitata','beethoven','saci'):
  raw=json.loads((repos/r/'tribo.json').read_text())
  raw['publicador']='tribo-os'
  p=root/w.registry.mount_name(raw)
  p.mkdir()
  for f in ['.origem-git.json','tribo.json']:(p/f).write_text(json.dumps(raw))
  (p/'index.html').touch()
 model=w.file_handlers()
 assert len([a for a in model['apps'] if a['id']!='externo-firefox'])==2 and len(model['icons'])>10
 a=model['types']['audio/mpeg']['handler']
 assert a and model['types']['video/mp4']['handler']!=a
 for kind,key,value,ok in [('defaults','audio',a,1),('icons','audio/mpeg','mime-code',1),('defaults','video',a,0),('icons','audio/mpeg','../foo',0)]:
  try:w.associate(None,dict(kind=kind,key=key,value=value));assert ok
  except HTTPException:assert not ok
 assert w.file_handlers()['types']['audio/mpeg']['icon']=='mime-code'
 (root/a/'index.html').unlink()
 assert not w.file_handlers()['types']['audio/mpeg']['handler']
 arquivos.WORKSPACE=d
 data=os.urandom(3500000)
 (root/'x.mp3').write_bytes(data)
 (root/'link.mp3').symlink_to(root/'x.mp3')
 for f in ['../x.mp3','@system/x.mp3','link.mp3','.secret/x.mp3']:
  try:media.workspace_media(f);raise AssertionError(f)
  except (HTTPException,OSError):pass
 async def worker(ident,path,req):
  assert await req.body()==b""
  return JSONResponse(media.workspace_media(req.query_params['path'],int(req.query_params['offset'])))
 dm.dispatch_worker=worker
 api=FastAPI()
 api.add_api_route('/{ident}/{path}',dm.dispatch)
 client=TestClient(api)
 for h,expected in [('',data),('bytes=15-1040000',data[15:1040001]),('bytes=-30',data[-30:]),('bytes=3130000-',data[3130000:]),('bytes=4100000-',None)]:
  r=client.get('/service-workspace.files/media?path=x.mp3',headers={'Range':h})
  assert r.status_code==(416 if expected is None else 206 if h else 200),r.text[:45]
  if expected is not None:assert r.content==expected
 print('OK')
