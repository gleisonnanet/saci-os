export const defaults=()=>({theme:'dark',palettes:{},icons:'original',iconSize:48,cursor:'graphite',size:32,radius:'native',spacing:'native'})
export const pointers={graphite:['#242424','#ffffff'],snow:['#ffffff','#152032'],lagoon:['#37dfcc','#082438'],amber:['#ffad42','#321611']}
export const cursorAliases={
 default:'left_ptr arrow top_left_arrow',pointer:'hand1 hand2 hand link',grab:'openhand open_hand',grabbing:'closedhand closed_hand',
 text:'xterm ibeam', 'vertical-text':'vertical_text',help:'question_arrow whats_this',wait:'watch busy',progress:'left_ptr_watch half-busy',
 'context-menu':'context_menu',copy:'dnd-copy',alias:'dnd-link',move:'fleur dnd-move all-scroll size_all', 'not-allowed':'forbidden crossed_circle',
 crosshair:'cross cross_reverse tcross diamond_cross',cell:'plus', 'zoom-in':'zoom_in','zoom-out':'zoom_out',
 'ew-resize':'sb_h_double_arrow size_hor h_double_arrow',
 'ns-resize':'sb_v_double_arrow size_ver v_double_arrow',
 'nwse-resize':'bd_double_arrow size_fdiag',
 'nesw-resize':'fd_double_arrow size_bdiag',
 'no-drop':'dnd-none','e-resize':'right_side','w-resize':'left_side','n-resize':'top_side','s-resize':'bottom_side',
 'nw-resize':'top_left_corner','se-resize':'bottom_right_corner','ne-resize':'top_right_corner','sw-resize':'bottom_left_corner',
 'row-resize':'split_v','col-resize':'split_h'
}
const names=new Map(Object.entries(cursorAliases).flatMap(([key,aliases])=>[key,...aliases.split(' ')].map(alias=>[alias,key])))
export function hotspot(kind,n){
  if(kind==='pointer')return [Math.round(n*11/32),Math.round(n*3/32)]
  if(['default','copy','alias','no-drop','help','progress','context-menu'].includes(kind))return [Math.round(n*3/32),Math.round(n*2/32)]
  return [n/2,n/2]
}
function artwork(kind,fill,stroke,arrow,frame){
  const path=d=>'<path d="'+d+'"/>'
  const ring=(x,y,r)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'"/>'
  const lines=d=>'<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'" stroke="'+stroke+'" stroke-width="4.5"/><path d="'+d+'" stroke="'+fill+'" stroke-width="2.1"/></g>'
  const rotate=(deg,body)=>'<g transform="rotate('+deg+' 16 16)">'+body+'</g>'
  if(kind==='grab'||kind==='move'){
    const arms=[0,90,180,270].map(deg=>rotate(deg,path('M16 2L20 10L16 11L12 10Z'))).join('')
    return arms+'<circle cx="16" cy="16" r="3" fill="#1594df"/>'
  }
  if(kind==='grabbing')return path('M16 2L22 9H18V14H23V10L30 16L23 22V18H18V23H22L16 30L10 23H14V18H9V22L2 16L9 10V14H14V9H10Z')
  if(['default','pointer'].includes(kind))return path(arrow)
  if(kind==='text'||kind==='vertical-text')return rotate(kind==='text'?0:90,lines('M11 4H21M16 4V28M11 28H21'))
  if(kind==='cell')return lines('M16 5V27M5 16H27')
  if(kind==='crosshair')return lines('M16 3V12M16 20V29M3 16H12M20 16H29')+ring(16,16,1)
  if(kind==='not-allowed')return '<circle cx="16" cy="16" r="14" stroke="none" fill="#e33636"/><g fill="none" stroke="white" stroke-width="2.6">'+ring(16,16,10)+path('M9 23L23 9')+'</g>'
  if(['alias','copy','no-drop'].includes(kind)){
    const [color,mark]={alias:['#0fbf91','M19 26L26 19M20 19H26V25'],copy:['#26b947','M19 23H27M23 19V27'],'no-drop':['#e33636','M19 27L27 19']}[kind]
    return path(arrow)+'<circle cx="23" cy="23" r="7" stroke="white" fill="'+color+'"/><path stroke="white" fill="none" d="'+mark+'"/>'
  }
  if(kind==='help')return path(arrow)+'<circle cx="23" cy="23" r="8" stroke="none" fill="#ffa51c"/><path stroke="white" fill="none" d="M20 21Q20 18 23 18Q28 19 23 23V24M23 27h.1"/>'
  if(kind.startsWith('zoom'))return lines('M20 20L28 28')+ring(13,13,10)+path('M8 13H18'+(kind==='zoom-in'?'M13 8V18':''))
  if(kind==='wait'||kind==='progress'){
    const spinner=rotate(frame*30,'<g fill="none" stroke-width="4"><circle cx="16" cy="16" r="11" stroke="#1167b6"/><path d="M16 5A11 11 0 0 1 27 16" stroke="#35eaff"/></g>')
    return kind==='wait'?spinner:path(arrow)+'<g transform="translate(12 12) scale(.62)">'+spinner+'</g>'
  }
  if(kind.endsWith('-resize')){
    const index=['e','se','s','sw','w','nw','n','ne'].indexOf(kind.split('-')[0])
    if(index!==-1)return rotate(index*45,path('M5 14H19V10L28 16L19 22V18H5Z'))
    const angle={'ns-resize':90,'nwse-resize':45,'nesw-resize':-45,'row-resize':90}[kind]||0
    const split=kind==='col-resize'||kind==='row-resize'
    return rotate(angle,lines('M9 10L3 16L9 22M23 10L29 16L23 22'+(split?'M3 16H11M21 16H29M16 6V26':'M3 16H29')))
  }
  const badge={copy:'M19 23H27M23 19V27',alias:'M19 26L26 19M20 19H26V25',help:'M20 21Q20 18 23 18Q28 19 23 23V24M23 26V27',progress:'M23 19V23L26 24','context-menu':'M19 20H27M19 23H27M19 26H27'}
  return path(arrow)+ring(23,23,8)+path(badge[kind])
}
export function pointerColors(name){
  if(!/^#[a-f0-9]{6}$/i.test(name))return pointers[name]||pointers.graphite
  const [r,g,b]=name.slice(1).match(/../g).map(pair=>{
    const v=parseInt(pair,16)/255
    return v<=.04045?v/12.92:((v+.055)/1.055)**2.4
  })
  return [name,.2126*r+.7152*g+.0722*b>.179?'#000000':'#ffffff']
}
export function pointer(name,size,hand=false,frame=0){
  const kind=hand===true?'pointer':hand||'default'
  const [fill,stroke]=pointerColors(name)
  const d=kind==='pointer'?'M9 16V5a2 2 0 0 1 4 0v8-3a2 2 0 0 1 4 0v3-2a2 2 0 0 1 4 0v3-1a2 2 0 0 1 4 0v7q0 4-3 7v2H11v-2L3 17q-1-3 2-3l4 4Z':'M3 3Q3 1 5 3L24 18Q26 20 23 20L15 21L10 27Q7 30 6 26Z'
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+size+'" height="'+size+'" viewBox="0 0 32 32"><g fill="'+fill+'" stroke="'+stroke+'" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">'+artwork(kind,fill,stroke,d,frame)+'</g></svg>'
  return 'data:image/svg+xml,'+encodeURIComponent(svg)
}
export function applyAppearance(doc,profile,theme){
  const root=doc.documentElement
  let sheet=doc.getElementById('tribo-appearance')
  if(!sheet){
    sheet=doc.createElement('style')
    sheet.id='tribo-appearance'
    doc.head.append(sheet)
  }
  const colors=profile.palettes[theme]||{}
  const values=Object.entries(colors).filter(([k,v])=>/^--paje-(color|volume|fs)-[a-z0-9-]+$/.test(k)&&/^#[a-f0-9]{6}$/i.test(v))
  const radius=profile.radius==='square'?[0,2,4,6]:profile.radius==='soft'?[8,12,16,22]:[]
  radius.forEach((n,i)=>values.push(['--paje-radius-'+['sm','md','lg','xl'][i],n+'px']))
  if(profile.spacing!=='native'){
    const base=profile.spacing==='compact'?.21:.29
    for(const n of [1,2,3,4,5,6,8,10])values.push(['--paje-space-'+n,(n*base)+'rem'])
  }
  root.dataset.iconStyle=profile.icons
  root.style.setProperty('--tribo-icon-size',profile.iconSize+'px')
  if(colors['--paje-color-primary']){
    for(const [key,percent] of [['tint',16],['tint-strong',30],['hud-line',32]]){
      values.push(['--desk-'+key,'color-mix(in srgb,var(--paje-color-primary) '+percent+'%,transparent)'])
    }
  }
  if(colors['--paje-color-bg']){
    values.push(['--desk-chrome-solid','var(--paje-color-bg)'],['--desk-chrome','color-mix(in srgb,var(--paje-color-bg) 80%,transparent)'])
  }
  let css=':root:root{'+values.map(([k,v])=>k+':'+v).join(';')+'}'
  if(sheet.textContent!==css)sheet.textContent=css
  usePointers(doc,profile)
}

const watchers=new WeakMap()
function usePointers(doc,{cursor,size,cursorColor}){
  if(cursor==='custom')cursor=cursorColor
  const previous=watchers.get(doc)
  if(previous?.cursor===cursor&&previous.size===size)return
  previous?.stop()
  watchers.delete(doc)
  if(!Object.hasOwn(pointers,cursor)&&!/^#[a-f0-9]{6}$/i.test(cursor))return
  const rules=doc.createElement('style')
  doc.head.appendChild(rules)
  const cache=new Map()
  let current,timer
  function clear(){clearInterval(timer);current?.removeAttribute('data-tribo-cursor');current=null}
  function update(event){
    clear()
    const el=event.composedPath().find(node=>node.nodeType===1)
    if(!el||el.tagName==='IFRAME')return
    const raw=doc.defaultView.getComputedStyle(el).cursor
    if(raw==='none'||raw.startsWith('url('))return
    const auto=el.closest('textarea,[contenteditable=true],input:not([type]),input[type=text],input[type=search],input[type=password],input[type=email],input[type=url],input[type=number]')?'text':el.closest('a[href],button:not(:disabled),select,summary,[role=button]')?'pointer':'default'
    const kind=raw==='auto'?auto:names.get(raw)
    if(!kind)return
    if(kind==='wait'||kind==='progress'){
      const [x,y]=hotspot(kind,size)
      const frames=Array.from({length:12},(_,i)=>'url("'+pointer(cursor,size,kind,i)+'") '+x+' '+y+', '+kind)
      let index=0
      current=el
      el.setAttribute('data-tribo-cursor',kind)
      function tick(){
        if(!el.isConnected)return clear()
        rules.textContent=[...cache.values()].join('')+'[data-tribo-cursor="'+kind+'"]{cursor:'+frames[index]+'!important}'
        index=(index+1)%12
      }
      tick()
      if(!doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches)timer=setInterval(tick,90)
      return
    }
    if(!cache.has(kind)){
      const [x,y]=hotspot(kind,size)
      cache.set(kind,'[data-tribo-cursor="'+kind+'"]{cursor:url("'+pointer(cursor,size,kind)+'") '+x+' '+y+', '+kind+' !important}')
      rules.textContent=[...cache.values()].join('\n')
    }
    current=el
    el.setAttribute('data-tribo-cursor',kind)
  }
  const events=['pointerover','pointerdown','pointerup','gotpointercapture','lostpointercapture']
  for(const name of events)doc.addEventListener(name,update,true)
  doc.addEventListener('pointerout',clear,true)

  // Propaga o cursor customizado (ex.: Grafite) para todos os iframes de mesma origem
  // (inclui apps Rust/WASM Craft, Saci, Loja, Configurações, etc.)
  const hookIframe = (iframe) => {
    const bind = () => {
      try {
        const cdoc = iframe.contentDocument
        if (cdoc && cdoc !== doc && cdoc.head) {
          usePointers(cdoc, { cursor, size, cursorColor })
        }
      } catch {}
    }
    bind()
    iframe.addEventListener('load', bind)
  }
  if (doc === document) {
    doc.querySelectorAll('iframe').forEach(hookIframe)
    const mo = new MutationObserver((muts) => {
      for (const m of muts) {
        for (const n of m.addedNodes) {
          if (n.nodeType !== 1) continue
          if (n.tagName === 'IFRAME') hookIframe(n)
          else n.querySelectorAll?.('iframe').forEach(hookIframe)
        }
      }
    })
    if (doc.body) mo.observe(doc.body, { childList: true, subtree: true })
    watchers.set(doc, { cursor, size, stop() {
      mo.disconnect()
      clear()
      rules.remove()
      for (const name of events) doc.removeEventListener(name, update, true)
      doc.removeEventListener('pointerout', clear, true)
    }})
    return
  }

  watchers.set(doc,{cursor,size,stop(){
    clear()
    rules.remove()
    for(const name of events)doc.removeEventListener(name,update,true)
    doc.removeEventListener('pointerout',clear,true)
  }})
}
