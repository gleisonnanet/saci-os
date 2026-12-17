// Shared by installed and preview applications on the isolated app origin.
(() => {
  if (parent === window) return
  const appearanceModule=import('/paje-ui/js/core/Appearance.js')
  import('/paje-ui/js/components/TriboSelect.js').catch(()=>{})
  import('/paje-ui/js/components/TriboColorPicker.js').catch(()=>{})
  const desktop = new URL(location.href)
  desktop.port = ({8446:'8445',8001:'8000',8766:'8765'})[location.port] || location.port
  window.addEventListener('message', event => {
    if (event.source !== parent || event.origin !== desktop.origin) return
    const {type,theme} = event.data || {}
    if (type !== 'paje:tema' || !['dark','light','high-contrast'].includes(theme)) return
    const root = document.documentElement
    if(event.data.appearance)appearanceModule.then(({applyAppearance})=>applyAppearance(document,event.data.appearance,theme))
    const fonts=event.data.typography
    if(fonts){
      for(const [id,name] of fonts.downloads||[]){
        if(!/^gf-[a-f0-9]{24}$/.test(id)||document.getElementById('face-'+id))continue
        const style=document.createElement('style')
        style.id='face-'+id
        style.textContent='@font-face{font-family:'+JSON.stringify(name)+';src:url("/paje-ui/fonts/'+id+'/regular.ttf");font-display:swap}'
        document.head.append(style)
      }
      root.style.setProperty('--paje-font-sans',fonts.sans)
      root.style.setProperty('--paje-font-mono',fonts.mono)
      root.style.fontSize=fonts.scale+'%'
    }
    root.dataset.theme = theme
    root.style.colorScheme = theme === 'light' ? 'light' : 'dark'
  })
  parent.postMessage({type:'paje:theme-request'},desktop.origin)
})()
