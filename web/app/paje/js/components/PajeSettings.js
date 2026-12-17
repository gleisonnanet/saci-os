// A janela pertence ao aplicativo da Loja. O desktop fornece só os controles da sessão.
import { windows } from '../services/WindowManager.js';
import { appById } from '../services/AppRegistry.js';
import { desktopState, WALLPAPERS } from '../services/DesktopState.js';
import { getLocale, locales, setLocale } from '../services/PajeLocale.js';

const id = 'web-tribo-os--8e6f7fc32da7419b9ee162a591b4b1b6';
const path = '/app/paje/configuracoes/index.html';
let pending = null;
let dock;

function settingsFrame() {
  return [...document.querySelectorAll('.paje-windows iframe')].find(frame => {
    const url = new URL(frame.src);
    return url.origin === location.origin && url.pathname === path;
  });
}

function openSettings(section) {
  if (!appById(id)) return windows.open('loja');
  pending = section;
  const existing = windows.windows.find(win => win.appId === id);
  if (existing) windows.focus(existing.id);
  else windows.open(id);
  const frame = settingsFrame();
  if (frame && section && frame.contentDocument?.readyState === 'complete' &&
      frame.contentDocument.querySelector('#content')) {
    frame.contentWindow.postMessage(sectionMessage(section),location.origin);
    pending = null;
  }
}

window.addEventListener('tribo:settings', () => openSettings(null));
window.addEventListener('paje:dock-customize', () => openSettings('dock'));

function appOrigin() {
  return location.protocol === 'https:' ? `https://${location.hostname}:8446` : 'http://127.0.0.1:8001';
}

function isWallpaperApp(app) {
  const services = app.git_instalado?.servicos || app.git?.servicos || [];
  return app.copia_instalada && services.some(s => s === 'desktop.wallpaper' || s.startsWith('desktop.wallpaper.'));
}

async function mountWallpaper(host, lang) {
  const labels = [
    ['Papel de parede estático', 'Papel de parede animado', 'Desativado (usar imagem estática)', 'Créditos:', 'Nenhum papel de parede animado instalado. Instale um aplicativo compatível com o protocolo desktop.wallpaper pela Loja.'],
    ['Static wallpaper', 'Animated wallpaper', 'Disabled (use static image)', 'Credits:', 'No animated wallpaper installed. Install an app compatible with the desktop.wallpaper protocol from the Store.'],
    ['Fondo estático', 'Fondo animado', 'Desactivado (usar imagen estática)', 'Créditos:', 'Ningún fondo animado instalado. Instala una aplicación compatible con el protocolo desktop.wallpaper desde la Tienda.']
  ][lang];

  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:grid;gap:14px;max-width:520px';

  const staticField = document.createElement('label');
  staticField.style.cssText = 'display:grid;gap:6px';
  const staticTitle = document.createElement('strong');
  staticTitle.textContent = labels[0];
  const select = document.createElement('select');
  select.className = 'paje-input';
  for (const w of WALLPAPERS) select.add(new Option(w.label, w.id));
  select.value = desktopState.get('wallpaper');
  select.onchange = () => {
    if (WALLPAPERS.some(w => w.id === select.value)) desktopState.set('wallpaper', select.value);
  };
  staticField.append(staticTitle, select);

  const animField = document.createElement('label');
  animField.style.cssText = 'display:grid;gap:6px';
  const animTitle = document.createElement('strong');
  animTitle.textContent = labels[1];
  const animSelect = document.createElement('select');
  animSelect.className = 'paje-input';
  animSelect.add(new Option(labels[2], ''));
  const creditsBox = document.createElement('small');
  creditsBox.style.cssText = 'opacity:.85;line-height:1.45';
  animField.append(animTitle, animSelect, creditsBox);

  const modeField = document.createElement('label');
  modeField.style.cssText = 'display:grid;gap:6px';
  const modeTitle = document.createElement('strong');
  modeTitle.textContent = ['Ativação do papel de parede animado', 'Animated wallpaper activation', 'Activación del fondo animado'][lang];
  const modeSelect = document.createElement('select');
  modeSelect.className = 'paje-input';
  const modeOpts = [
    ['off', ['Desativado (manter estático)', 'Disabled (keep static)', 'Desactivado (mantener estático)'][lang]],
    ['always', ['Sempre ativo (manter rodando)', 'Always active', 'Siempre activo'][lang]],
    ['idle', ['Ativar por ociosidade (trocar ao ficar parado)', 'Activate when idle', 'Activar por inactividad'][lang]],
  ];
  for (const [v, t] of modeOpts) modeSelect.add(new Option(t, v));
  modeSelect.value = desktopState.get('animatedWallpaperMode') || (desktopState.get('animatedWallpaper') ? 'always' : 'off');
  modeField.append(modeTitle, modeSelect);

  const idleField = document.createElement('label');
  idleField.style.cssText = 'display:grid;gap:6px';
  const idleTitle = document.createElement('strong');
  idleTitle.textContent = ['Tempo de ociosidade para ativar', 'Idle time before activation', 'Tiempo de inactividad'][lang];
  const idleSelect = document.createElement('select');
  idleSelect.className = 'paje-input';
  for (const [sec, txt] of [[15, '15 segundos'], [30, '30 segundos'], [60, '1 minuto'], [120, '2 minutos'], [300, '5 minutos']]) {
    idleSelect.add(new Option(txt, String(sec)));
  }
  idleSelect.value = String(desktopState.get('animatedWallpaperIdleSec') || 60);
  idleField.append(idleTitle, idleSelect);

  const syncModeVisibility = () => {
    const hasAnim = !!animSelect.value;
    modeField.hidden = !hasAnim;
    idleField.hidden = !hasAnim || modeSelect.value !== 'idle';
  };

  wrap.append(staticField, animField, modeField, idleField);
  host.replaceChildren(wrap);

  const origin = appOrigin();
  const metaById = new Map();
  const renderCredits = (id) => {
    creditsBox.replaceChildren();
    if (!id) return;
    const meta = metaById.get(id);
    const c = meta?.creditos;
    if (!c) return;
    const text = document.createTextNode(`${labels[3]} ${c.autor || ''}${c.autor && c.projeto ? ' — ' : ''}${c.projeto || ''} `);
    creditsBox.append(text);
    if (c.url && /^https?:\/\//.test(c.url)) {
      const a = document.createElement('a');
      a.href = c.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = c.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
      creditsBox.append(a);
    }
  };

  try {
    const res = await fetch('/api/loja/apps', { cache: 'no-store' });
    const data = res.ok ? await res.json() : { apps: [] };
    const animated = (data.apps || []).filter(isWallpaperApp);
    if (!animated.length) {
      creditsBox.textContent = labels[4];
    } else {
      for (const app of animated) {
        animSelect.add(new Option(app.nome || app.id, app.id));
        try {
          const mRes = await fetch(`${origin}/app/${encodeURIComponent(app.id)}/wallpaper.json`, { cache: 'no-store' });
          if (mRes.ok) metaById.set(app.id, await mRes.json());
        } catch { /* metadados opcionais */ }
      }
      const current = desktopState.get('animatedWallpaper') || '';
      if (animated.some(a => a.id === current)) animSelect.value = current;
      renderCredits(animSelect.value);
      syncModeVisibility();
    }
  } catch { /* mantém opção desativado */ }

  syncModeVisibility();

  animSelect.onchange = () => {
    desktopState.set('animatedWallpaper', animSelect.value);
    if (animSelect.value && (desktopState.get('animatedWallpaperMode') || 'off') === 'off') {
      modeSelect.value = 'always';
      desktopState.set('animatedWallpaperMode', 'always');
    } else if (!animSelect.value) {
      modeSelect.value = 'off';
      desktopState.set('animatedWallpaperMode', 'off');
    }
    renderCredits(animSelect.value);
    syncModeVisibility();
  };
  modeSelect.onchange = () => {
    desktopState.set('animatedWallpaperMode', modeSelect.value);
    syncModeVisibility();
  };
  idleSelect.onchange = () => {
    desktopState.set('animatedWallpaperIdleSec', Number(idleSelect.value) || 60);
  };
}

function mount(host, section) {
  if (section === 'dock') {
    dock ??= document.createElement('paje-dock-settings');
    host.replaceChildren(dock);
    return;
  }
  const lang = {'en-US':1,'es-ES':2}[getLocale()] || 0;
  if (section === 'wallpaper') {
    mountWallpaper(host, lang);
    return;
  }
  const choices = {
    region: ['locale', locales],
    themes: ['theme', {dark:['Escuro','Dark','Oscuro'],light:['Claro','Light','Claro'],'high-contrast':['Alto contraste','High contrast','Alto contraste']}],
  };
  if (!Object.hasOwn(choices,section)) return;
  const [key,values] = choices[section];
  const select = document.createElement('select');
  select.className = 'paje-input';
  select.setAttribute('aria-labelledby','desktop-section-title');
  for (const [value,label] of Object.entries(values)) {
    select.add(new Option(Array.isArray(label) ? label[lang] : label,value));
  }
  select.value = key === 'locale' ? getLocale() : desktopState.get(key);
  select.onchange = () => {
    if (!Object.hasOwn(values,select.value)) return;
    if (key === 'locale') setLocale(select.value);
    else desktopState.set(key, select.value);
  };
  host.replaceChildren(select);
}

window.addEventListener('message',event=>{
  if (event.origin !== location.origin || event.data?.type !== 'paje:settings-controls') return;
  const frame = settingsFrame();
  if (!frame || event.source !== frame.contentWindow) return;
  const section = event.data.section;
  if (section === 'ready') {
    if (pending) event.source.postMessage(sectionMessage(pending),location.origin);
    pending = null;
    return;
  }
  const host = frame.contentDocument.querySelector('#desktop-control');
  if (host && host.dataset.section === section) mount(host,section);
});

function sectionMessage(section){
  return typeof section==='string'?{type:'tribo:section',section}:section;
}

window.addEventListener('message',event=>{
  if(event.data?.type!=='tribo:scan'||typeof event.data.path!=='string'||event.data.path.length>1024)return;
  const frame=[...document.querySelectorAll('.paje-windows iframe')].find(f=>f.contentWindow===event.source);
  if(!frame)return;
  const url=new URL(frame.src);
  if(url.origin!==event.origin||!['/app/saci/index.html','/app/tribo-os--8eba6dd7f1bd48818b8fdc5072cee5aa/index.html'].includes(url.pathname))return;
  openSettings({type:'tribo:scan',path:event.data.path});
});
