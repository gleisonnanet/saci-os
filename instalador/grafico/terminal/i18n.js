// App-local catalog. The desktop supplies the global locale through its message protocol.
const TerminalI18n = (() => {
  const languages = Object.keys(TERMINAL_TRANSLATIONS);
  const fallback = 'pt-BR';
  const normalize = value => languages.includes(value) ? value : fallback;
  let globalLocale = normalize(localStorage.getItem('terminal.globalLocale'));
  let override = localStorage.getItem('terminal.locale') || '';
  if (!languages.includes(override)) override = '';
  const locale = () => override || globalLocale;
  const t = key => TERMINAL_TRANSLATIONS[locale()][key] || key;
  const original = new WeakMap();
  function apply(root=document) {
    for (const node of root.querySelectorAll('[data-i18n]')) node.textContent=t(node.dataset.i18n);
    for (const node of root.querySelectorAll('[data-i18n-html]')) {
      if (!original.has(node)) original.set(node,node.innerHTML);
      node.innerHTML=t(original.get(node)); // trusted local catalog markup
    }
    for (const attr of ['title','aria-label','placeholder']) {
      for (const node of root.querySelectorAll('[data-i18n-'+attr+']')) node.setAttribute(attr,t(node.getAttribute('data-i18n-'+attr)));
    }
  }
  function refresh() {
    document.documentElement.lang=locale();
    apply();
    window.dispatchEvent(new CustomEvent('terminal:locale-change'));
  }
  function global(value, savedOverride) {
    if (typeof savedOverride === 'string') {override=languages.includes(savedOverride)?savedOverride:'';}
    globalLocale=normalize(value);
    localStorage.setItem('terminal.globalLocale',globalLocale);
    refresh();
  }
  function setOverride(value) {
    override=languages.includes(value)?value:'';
    if (override) localStorage.setItem('terminal.locale',override);
    else localStorage.removeItem('terminal.locale');
    refresh();
    parent.postMessage({type:"paje:locale-override",locale:override},"http://127.0.0.1:8000");
  }
  return {t,apply,refresh,locale,global,setOverride,get override(){return override;}};
})();
TerminalI18n.refresh();
parent.postMessage({type:"paje:locale-request"},"http://127.0.0.1:8000");
