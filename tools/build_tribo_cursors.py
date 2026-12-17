"""Render the same SVGs for Xcursor as the web pointer preview. Build-time only."""
import base64
import json
import struct
from pathlib import Path
from playwright.sync_api import sync_playwright

web=Path(__file__).resolve().parents[1]/'web/paje-ui'
source=(web/'js/core/Appearance.js').read_text()
sizes=(24,32,40,48)
image_type=0xfffd0002


def build(page, theme, hand):
    count=12 if hand in ('wait','progress') else 1
    table=bytearray(struct.pack('<4sIII',b'Xcur',16,65536,len(sizes)*count))
    data=bytearray()
    for n,frame in ((size,i) for size in sizes for i in range(count)):
        pixels=page.evaluate('''async ([theme,n,hand,frame])=>{
          const img=new Image()
          img.src=pointer(theme,n,hand,frame)
          await img.decode()
          const c=document.createElement('canvas')
          c.width=c.height=n
          const ctx=c.getContext('2d')
          ctx.drawImage(img,0,0)
          return [...ctx.getImageData(0,0,n,n).data]
        }''',[theme,n,hand,frame])
        table.extend(struct.pack('<III',image_type,n,16+12*len(sizes)*count+len(data)))
        x,y=page.evaluate('([kind,n])=>hotspot(kind,n)',[hand,n])
        data.extend(struct.pack('<9I',36,image_type,n,1,n,n,x,y,90 if count>1 else 0))
        for offset in range(0,len(pixels),4):
            r,g,b,a=pixels[offset:offset+4]
            data.extend([round(b*a/255),round(g*a/255),round(r*a/255),a])
    return base64.b64encode(table+data).decode()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        page=browser.new_page()
        page.add_script_tag(content=source.replace('export ',''))
        import gzip
        aliases=page.evaluate('cursorAliases')
        result={theme:{kind:build(page,theme,kind) for kind in aliases}
                for theme in page.evaluate('Object.keys(pointers)')}
        page.evaluate('''Object.assign(pointers,{
          base:['#000000','#000000'],ink:['#ffffff','#000000'],edge:['#000000','#ffffff']
        })''')
        masks={layer:{kind:build(page,layer,kind) for kind in aliases}
               for layer in ('base','ink','edge')}
        data=json.dumps(dict(aliases=aliases,themes=result,masks=masks)).encode()
        (web/'cursors.json.gz').write_bytes(gzip.compress(data,compresslevel=9,mtime=0))
        browser.close()
