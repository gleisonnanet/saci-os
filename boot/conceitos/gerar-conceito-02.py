"""Gera conceito visual localmente pelo ComfyUI; não altera os arquivos ativos."""
import json, time, urllib.request
from pathlib import Path
from urllib.parse import urlencode
base='http://127.0.0.1:8188'
def get(path):
    with urllib.request.urlopen(base+path,timeout=30) as r:return json.load(r)
def node(kind,**inputs):return {'class_type':kind,'inputs':inputs}
prompt={
 '1':node('CheckpointLoaderSimple',ckpt_name='JuggerMagineXL.safetensors'),
 '2':node('CLIPTextEncode',clip=['1',1],text='Premium operating system boot splash brand artwork, deep near-black charcoal background with subtle emerald teal atmosphere, one stunning original geometric emblem in the center: six abstract human figures seen from above forming a circular community, each figure represented by a small round head and two linked curved arms, holding hands, six distinct luminous bronze and turquoise forms woven together as one, elegant contemporary visual identity inspired by community and belonging, unified circle with open center, sophisticated precision crafted metal and glass, restrained light, abstract human pictograms, symmetric clear silhouette, realistic refined material, generous negative space all around, dark cinematic studio lighting, perfectly centered, high end product design, landscape 16:9, no words, no letters, no typography, no text'),
 '3':node('CLIPTextEncode',clip=['1',1],text='text, letters, words, watermark, mascot, realistic face, headdress, feather, caricature, flag, clutter, busy background, white background, cheap logo, neon rainbow, screenshot, UI, progress bar, distorted shapes'),
 '4':node('EmptyLatentImage',width=1280,height=720,batch_size=1),
 '5':node('KSampler',model=['1',0],positive=['2',0],negative=['3',0],latent_image=['4',0],seed=614284,steps=24,cfg=5.5,sampler_name='dpmpp_2m',scheduler='karras',denoise=1.0),
 '6':node('VAEDecode',samples=['5',0],vae=['1',2]),
 '7':node('SaveImage',images=['6',0],filename_prefix='tribo_boot/conceito')
}
out=Path(__file__).resolve().parent
(out/'workflow-api-02.json').write_text(json.dumps(prompt,indent=2))
req=urllib.request.Request(base+'/prompt',data=json.dumps({'prompt':prompt}).encode(),headers={'Content-Type':'application/json'})
with urllib.request.urlopen(req) as r:job=json.load(r)['prompt_id']
print(job,flush=True)
for _ in range(240):
    time.sleep(2)
    record=get('/history/'+job).get(job)
    if record:
        if record.get('status',{}).get('status_str')!='success':raise RuntimeError(record['status'])
        for data in record['outputs']['7']['images']:
            with urllib.request.urlopen(base+'/view?'+urlencode(data)) as r:
                (out/'conceito-02.png').write_bytes(r.read())
        print(out/'conceito-02.png')
        break
else: raise TimeoutError(job)
