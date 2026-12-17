"""Isolated contract check with a mock manager and a Texto app."""
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from playwright.sync_api import sync_playwright

base=Path(__file__).resolve().parents[1]
samples={'Documents/Primeiro.txt':'primeiro arquivo', 'Documents/Outro arquivo.txt':'segundo arquivo'}
def route(r):
    url=urlsplit(r.request.url)
    path=url.path
    if path=='/':
        return r.fulfill(content_type='text/html',body="""
        <section class="paje-window" data-window="1"><iframe src="http://127.0.0.1:8001/app/saci/index.html"></iframe></section>
        <script type="module">
        import {bindFiles} from '/app/paje/js/services/FileHandlers.js';
        const manager={windows:[{id:1,appId:'web-saci'}],open(id){
          if(id!=='web-test-editor') throw Error('Unexpected handler');
          if(this.windows.length===2)return this.windows[1];
          const w={id:2,appId:id};this.windows.push(w);
          document.body.insertAdjacentHTML('beforeend','<section class="paje-window" data-window="2"><iframe src="http://127.0.0.1:8001/texto/index.html"></iframe></section>');
          return w;
        }};
        bindFiles(manager,async()=>{},{on(){}});
        </script>""")
    if path=='/app/saci/index.html':
        return r.fulfill(content_type='text/html',body='<main>Saci</main>')
    if path=='/api/loja/apps/associacoes':
        return r.fulfill(json={'types':{'text/plain':{'handler':'test-editor','extensions':['txt']}}})
    if path.startswith('/api/apps/service-workspace.files/'):
        name=parse_qs(url.query)['path'][0]
        headers={'Access-Control-Allow-Origin':'http://127.0.0.1:8001','Access-Control-Allow-Credentials':'true',
                 'Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
        if r.request.method=='OPTIONS':return r.fulfill(headers=headers)
        if path.endswith('/edit'):samples[name]=r.request.post_data_json['content']
        return r.fulfill(headers=headers,json={'content':samples[name],'size':len(samples[name]),'mtime':'test'})
    root=base/'web'
    if path.startswith('/vendor/'):root=base/'instalador/grafico/terminal'
    if path.startswith(('/saci/','/texto/')):root=base.parent/'tribo-os'
    f=root/path.lstrip('/')
    if f.is_file():return r.fulfill(path=f)
    r.fulfill(status=404)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page()
    page.route('**/*',route)
    page.goto('http://127.0.0.1:8000/')
    for path,value in samples.items():
        sender=page.frames[1]
        sender.evaluate("async path=>(await import('/saci/js/services/Associations.js')).fileRequest(path)",path)
        editor=page.frames[2]
        editor.wait_for_function("path=>document.querySelector('#path')?.textContent===path",arg=path,timeout=4500)
        assert editor.evaluate('monaco.editor.getEditors()[0].getValue()')==value
        assert len(page.frames)==3
    editor.evaluate("monaco.editor.getEditors()[0].setValue('saved')")
    editor.locator('#save').click()
    editor.wait_for_function("document.querySelector('output').textContent==='Salvo'",timeout=4000)
    assert samples['Documents/Outro arquivo.txt']=='saved'
    browser.close()
    print('OK: two distinct files, one editor window')
