from pathlib import Path
from urllib.parse import urlparse
import sys
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'instalador/api'))
from tribo_controls import Notifications
from pydantic import ValidationError
for bad in [dict(mode='other'),dict(seconds=0),dict(seconds=61),dict(position='under'),dict(colors={'error':'url(x)'})]:
    try: Notifications(**bad)
    except ValidationError: continue
    raise AssertionError(bad)
cfg=Notifications().model_dump()
def handle(route):
    path=urlparse(route.request.url).path
    if path=='/':
        return route.fulfill(content_type='text/html',body="""<html lang="pt"><style>section.paje-window{position:absolute;left:900px}</style><link rel="stylesheet" href="/paje-ui/css/paje.css"><body>
        <section class="paje-window" data-window="w1"><iframe src="http://127.0.0.1:8001/child"></iframe></section>
        <iframe id="settings" width="840" height="610" src="/panel"></iframe>
        <script type="module">
        import {startNotifications} from '/app/paje/js/services/Notifications.js';
        import {globalEventBus} from '/paje-ui/js/core/EventBus.js';
        startNotifications({windows:[{id:'w1',title:'Saci',url:'http://127.0.0.1:8001/child'}]});
        window.bus=globalEventBus;
        </script></body></html>""")
    if path=='/child':return route.fulfill(content_type='text/html',body='<body>App</body>')
    if path=='/panel':
        return route.fulfill(content_type='text/html',body="""<link rel="stylesheet" href="/paje-ui/css/paje.css"><link rel="stylesheet" href="/settings.css"><main style="height:100vh;box-sizing:border-box" id="content" class="content"><section></section></main><script type="module">import {mount} from '/modulos/notifications-panel.js';mount(document.querySelector('section'),{title:'Notificações',locale:'pt',esc:x=>x})</script>""")
    if path.endswith('/controls/notifications'):
        if route.request.method=='POST':cfg.update(Notifications(**route.request.post_data_json).model_dump())
        return route.fulfill(json=cfg)
    f=(root/'web' if path.startswith(('/paje-ui/','/app/')) else root.parent/'tribo-os/configuracoes')/path.lstrip('/')
    if f.is_file():return route.fulfill(path=f)
    route.fulfill(status=404)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=b.new_page(viewport={'width':1200,'height':820})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',handle)
    page.set_default_timeout(3000)
    page.goto('http://127.0.0.1:8000/')
    panel=page.frame_locator('#settings')
    panel.locator('[data-mode=confirm]').click()
    panel.locator('[data-anim=none]').click()
    panel.locator('[data-pos=top-left]').click()
    panel.locator('[data-title]').fill('Título de teste')
    panel.locator('[data-message]').fill('Mensagem do desktop')
    panel.locator('[data-test=single]').click()
    assert not panel.locator('paje-toast').count()
    test=page.locator('paje-toast')
    assert test.bounding_box()['x']==16 and cfg['position']=='bottom-right'
    test.get_by_text('OK').click()
    panel.locator('[data-test=modal]').click()
    page.locator('dialog[open]').get_by_text('Mensagem do desktop').wait_for()
    page.locator('dialog button').last.click()
    for pos in panel.locator('[data-pos]').all():
        pos.click()
        panel.locator('[data-save]').click()
        panel.locator('[data-test=stack]:enabled').wait_for()
        page.evaluate("bus.emit('tribo:notify',{message:'<b>teste</b>'})")
        card=page.locator('paje-toast')
        box=card.bounding_box()
        y,x=cfg['position'].split('-')
        assert abs(box['x']+box['width']/2-{'left':201,'center':600,'right':999}[x])<30,box
        assert abs(box['y']+box['height']/2-{'top':90,'middle':410,'bottom':700}[y])<40,box
        assert not card.locator('b').count()
        card.get_by_text('OK').click()
    panel.locator('[data-tab="1"]').click()
    panel.locator('[data-color=error]').fill('#d61991')
    panel.locator('[data-save]').click()
    panel.locator('[data-test=stack]').click()
    assert page.locator('paje-toast').count()==4
    assert page.locator('paje-toast[data-type=error]').evaluate("el=>getComputedStyle(el).borderLeftColor")=='rgb(214, 25, 145)'
    for _ in range(4):page.locator('paje-toast button').first.click()
    page.frames[1].evaluate("""async()=>{const {globalEventBus}=await import('/paje-ui/js/core/EventBus.js');globalEventBus.emit('tribo:modal',{title:'Pergunta',onResult:r=>window.result=r})}""")
    page.locator('dialog button').last.click()
    page.frames[1].wait_for_function('window.result===true')
    page.frames[1].evaluate("""async()=>{const {PajeToast}=await import('/paje-ui/js/components/PajeToast.js');PajeToast.show({title:'Arquivo',mode:'close'})}""")
    page.locator('paje-toast').get_by_text('Saci').wait_for()
    page.locator('paje-toast button').click()
    page.mouse.move(0,0)
    page.evaluate("bus.emit('tribo:notify',{mode:'timer',duration:1000,title:'timer'})")
    page.wait_for_timeout(1300)
    assert page.locator('paje-toast').count()==0
    assert not errors,errors
    print('OK 9 positions, colors, queue, timer, close, confirm, modal, app bridge')
    b.close()
