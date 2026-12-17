from pathlib import Path
from urllib.parse import urlparse
import sys
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'instalador/api'))
from tribo_controls import DesktopSession,WindowPreferences
prefs=WindowPreferences().model_dump()
assert not prefs['restoreSession']
prefs['restoreSession']=True
snapshot=None
def handle(route):
    global snapshot
    path=urlparse(route.request.url).path
    if path=='/':
        return route.fulfill(content_type='text/html',body='<div class="paje-windows"></div>')
    if path.endswith('/windows/session'):
        if route.request.method=='POST':
            snapshot=DesktopSession.model_validate(route.request.post_data_json).model_dump()
            return route.fulfill(json={'saved':True})
        return route.fulfill(json={'preferences':prefs,'session':snapshot,'startup':startup})
    file=root/'web'/path.lstrip('/')
    if file.is_file():return route.fulfill(path=file)
    route.fulfill(status=404)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page()
    page.route('**/*',handle)
    def start():
        page.goto('http://127.0.0.1:8000/')
        page.evaluate("""async()=>{
          const {bindSession}=await import('/app/paje/js/services/DesktopSession.js')
          const {bindLayout}=await import('/app/paje/js/services/WindowLayout.js')
          const {WindowManager}=await import('/app/paje/js/services/WindowManager.js')
          const m=window.m=new WindowManager()
          bindLayout(m)
          bindSession(m,{shared:()=>true,bounds:w=>w.box||[.2,.1,.6,.4],place:(w,b,t)=>{w.box=b;w.tile=t},refresh:async()=>{}})
        }""")
        page.wait_for_timeout(200)
    startup="desktop"
    start()
    page.evaluate("m.spaceCount=3;m.space=2;m.open('loja')")
    page.wait_for_timeout(700)
    assert snapshot['windows'][0]['space']==2
    start()
    assert page.evaluate('m.space===2&&m.spaceCount===3&&m.active.appId==="loja"&&m.active.box[2]===.6')
    prefs['restoreSession']=False
    startup='root'
    start()
    assert page.evaluate('!m.windows.length&&m.space===0')
    assert page.evaluate("async()=>(await import('/app/paje/js/services/DesktopState.js')).desktopState.get('mode')==='futurista'")
    page.evaluate('''async()=>{
      await import('/app/paje/js/components/PajeSearch.js')
      const search=document.createElement('paje-search')
      document.body.append(search)
      search.open()
    }''')
    assert page.locator('paje-search [data-filter]').count()==0
    for query,count in [('Personalizar Dock',0),('Mostrar área de trabalho',0),('Loja',1)]:
        page.locator('paje-search input').fill(query)
        assert page.locator('paje-search [role=option]').count()==count
    print('OK restore enabled, disabled, bounds, focus, spaces')
    browser.close()
