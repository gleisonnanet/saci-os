from pathlib import Path
from urllib.parse import urlparse
import sys
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'instalador/api'))
from tribo_controls import WindowPreferences
cfg=WindowPreferences().model_dump()

def handle(route):
    path=urlparse(route.request.url).path
    if path=='/':
        return route.fulfill(content_type='text/html',body="""<link rel="stylesheet" href="/app/paje/css/windows.css"><style>.paje-windows{position:absolute;inset:36px 0 0;--dock-bottom:56px}</style>
        <div class="paje-windows"></div><main></main>
        <script type="module">
        import * as layout from '/app/paje/js/services/WindowLayout.js';
        import {mount} from '/modulos/windows-panel.js';
        window.layout=layout;
        await mount(document.querySelector('main'),{title:'Janelas',locale:'pt',esc:x=>x})
        </script>""")
    if path.endswith('/controls/windows'):
        if route.request.method=='POST':
            cfg.update(WindowPreferences(**route.request.post_data_json).model_dump())
        return route.fulfill(json=cfg)
    f=(root/'web' if path.startswith(('/paje-ui/','/app/')) else root.parent/'tribo-os/configuracoes')/path.lstrip('/')
    if f.is_file():return route.fulfill(path=f)
    route.fulfill(status=404)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(viewport={'width':1200,'height':820})
    page.route('**/*',handle)
    page.goto('http://127.0.0.1:8000/')
    page.set_default_timeout(3000)
    for selector in ['[data-value=hover]','[data-value="1"]','[data-option=corners]','[data-save]']:
        page.locator(selector).dispatch_event('click')
    page.get_by_text('Alterações salvas').wait_for()
    assert cfg['focus']=='hover' and not cfg['corners']
    for x,side in [(1,'left'),(1199,'right')]:
        for y,prefix in [(38,'top-'),(400,''),(800,'bottom-')]:
            tile=page.evaluate('([x,y])=>layout.edge(x,y)',[x,y])
            assert tile==prefix+side
            box=page.evaluate('tile=>layout.tileRect(tile)',tile)
            assert box['width']==588 and box['height']==(352 if prefix else 712)
    page.locator('[data-value="2"]').click()
    page.locator('[data-axis=horizontal]').press('ArrowRight')
    page.locator('input[maxlength]').fill('Trabalho')
    page.locator('[data-add]').click()
    page.locator('[data-save]').click()
    page.get_by_text('Alterações salvas').wait_for()
    assert cfg['layouts']==[dict(name='Trabalho', horizontal=51, vertical=50)]
    page.evaluate("""async()=>{
      const {bindDividers}=await import('/app/paje/js/services/WindowDividers.js')
      const {globalEventBus:bus}=await import('/paje-ui/js/core/EventBus.js')
      const manager={windows:['top-left','bottom-left','right'].map((tile,z)=>({tile,z})),emit:()=>bus.emit('paje:windows',{})}
      layout.bindLayout(manager)
      bindDividers(manager)
      bus.on('tribo:split',d=>bus.emit('tribo:windows-profile',d))
      manager.emit()
    }""")
    for axis in ['horizontal','vertical']:
        bar=page.locator('[data-split='+axis+']')
        pos=bar.bounding_box()
        page.mouse.move(pos['x']+pos['width']/2,pos['y']+pos['height']/2)
        page.mouse.down()
        page.mouse.move(740,488,steps=6)
        page.mouse.up()
        assert int(bar.get_attribute('aria-valuenow'))>55
    for x,y,expected in [(55,815,'bottom-left'),(1150,755,'bottom-right'),(600,819,'bottom'),
                         (600,755,'bottom'),(600,0,'max'),(250,0,'top'),(1160,5,'top-right')]:
        assert page.evaluate('([x,y])=>layout.edge(x,y)',[x,y])==expected
    page.evaluate('''async()=>{
      const {bindArrows}=await import('/app/paje/js/services/WindowKeys.js')
      const {globalEventBus}=await import('/paje-ui/js/core/EventBus.js')
      window.arrows=[]
      globalEventBus.on('tribo:window-arrow',d=>arrows.push(d))
      bindArrows(document,{activeId:'w1'},null,()=>arrows.push('menu'))
    }''')
    page.keyboard.press('Meta+Shift+ArrowDown')
    page.keyboard.press('Meta+ArrowLeft')
    page.keyboard.press('Meta')
    assert page.evaluate('arrows')==[dict(id='w1',direction='down',shift=True),dict(id='w1',direction='left',shift=False),'menu']
    browser.close()
    print('OK settings, halves and quarters')
