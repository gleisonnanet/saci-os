from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

web=Path(__file__).resolve().parents[1]/'web'
def handle(route):
    path=urlparse(route.request.url).path
    if path=='/':
        return route.fulfill(content_type='text/html',body="""<!doctype html>
        <link rel="stylesheet" href="/app/paje/css/windows.css">
        <div class="paje-tray"></div><div class="paje-windows">
        <div data-window="w1" class="paje-window" style="width:720px;height:500px"><iframe></iframe></div></div>""")
    file=web/path.lstrip('/')
    if file.is_file():return route.fulfill(path=file)
    route.fulfill(status=404)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page()
    page.set_default_timeout(2500)
    page.route('**/*',handle)
    page.goto('http://127.0.0.1:8000/')
    page.evaluate("""async()=>{
      const {bindSpaces}=await import('/app/paje/js/services/Spaces.js')
      const {globalEventBus:bus}=await import('/paje-ui/js/core/EventBus.js')
      const {WindowManager}=await import('/app/paje/js/services/WindowManager.js')
      const m=window.m=new WindowManager()
      m.windows.push({id:'w1',title:'App',space:0,width:720,height:500,x:0,y:0})
      bus.on('tribo:space',d=>m.changeSpace({...d,key:d.id}))
      bindSpaces(m)
      window.original=document.querySelector('iframe').contentWindow
    }""")
    page.locator('#tribo-spaces').dispatch_event('click')
    page.locator('.space-add').click()
    page.locator('.space-card').drag_to(page.locator('[data-space="2"] .space-mini'))
    assert page.evaluate('m.windows[0].space')==2
    page.locator('[data-space="2"] .space-select').click()
    assert page.evaluate('m.space===2&&!m.overview')
    page.locator('#tribo-spaces').dispatch_event('click')
    page.locator('[data-space="2"] .space-remove').click()
    assert page.evaluate("m.space===1&&m.windows[0].space===1&&original===document.querySelector('iframe').contentWindow")
    page.keyboard.press('Escape')
    assert page.evaluate('!m.overview')
    print('OK spaces')
    browser.close()
