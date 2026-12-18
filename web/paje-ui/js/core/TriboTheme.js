// Shared by installed and preview applications on the isolated app origin.
(() => {
  if (parent === window) return
  const appearanceModule = import('/paje-ui/js/core/Appearance.js')
  const originModule = import('/paje-ui/js/core/TriboOrigin.js')
  import('/paje-ui/js/tribo-framework.js').catch(() => {})

  let sameOriginParent = false
  try {
    sameOriginParent = parent.location.origin === location.origin
  } catch {
    sameOriginParent = false
  }

  // If this iframe is nested inside another frame on the SAME origin (e.g. tribo-craft-host),
  // mirror theme/styles directly from parent without firing a mismatched cross-origin postMessage.
  if (sameOriginParent) {
    const syncFromParent = () => {
      try {
        const pRoot = parent.document.documentElement
        const root = document.documentElement
        const theme = pRoot.dataset.theme
        if (theme && ['dark', 'light', 'high-contrast'].includes(theme)) {
          root.dataset.theme = theme
          root.style.colorScheme = theme === 'light' ? 'light' : 'dark'
        }
        const cssText = pRoot.getAttribute('style')
        if (cssText) {
          for (const prop of ['--paje-font-sans', '--paje-font-mono']) {
            const val = pRoot.style.getPropertyValue(prop)
            if (val) root.style.setProperty(prop, val)
          }
          if (pRoot.style.fontSize) root.style.fontSize = pRoot.style.fontSize
        }
      } catch { /* parent navigating */ }
    }
    syncFromParent()
    try {
      new MutationObserver(syncFromParent).observe(parent.document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme', 'style'],
      })
    } catch { /* ignore */ }
    return
  }

  originModule.then(({ desktopOrigin, postToParent }) => {
    const desktop = desktopOrigin()
    window.addEventListener('message', event => {
      if (event.source !== parent || event.origin !== desktop) return
      const { type, theme } = event.data || {}
      if (type !== 'paje:tema' || !['dark', 'light', 'high-contrast'].includes(theme)) return
      const root = document.documentElement
      if (event.data.appearance) appearanceModule.then(({ applyAppearance }) => applyAppearance(document, event.data.appearance, theme))
      const fonts = event.data.typography
      if (fonts) {
        for (const [id, name] of fonts.downloads || []) {
          if (!/^gf-[a-f0-9]{24}$/.test(id) || document.getElementById('face-' + id)) continue
          const style = document.createElement('style')
          style.id = 'face-' + id
          style.textContent = '@font-face{font-family:' + JSON.stringify(name) + ';src:url("/paje-ui/fonts/' + id + '/regular.ttf");font-display:swap}'
          document.head.append(style)
        }
        root.style.setProperty('--paje-font-sans', fonts.sans)
        root.style.setProperty('--paje-font-mono', fonts.mono)
        root.style.fontSize = fonts.scale + '%'
      }
      root.dataset.theme = theme
      root.style.colorScheme = theme === 'light' ? 'light' : 'dark'
    })
    postToParent({ type: 'paje:theme-request' })
  }).catch(() => {})
})()
