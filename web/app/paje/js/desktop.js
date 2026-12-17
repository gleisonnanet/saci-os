import {bindArrows} from './services/WindowKeys.js';
import {art} from './services/AppArt.js';
import {appIcon} from '/loja/icones.js';
import { graphicApps, handleGraphicAction } from './services/NativeSessions.js';
/**
 * Pajé Desktop — Módulo principal
 *
 * A concha do Saci OS, em dois modos:
 *
 * • **Desktop** — painel inferior, menu de aplicações por categoria e janelas,
 *   na linha do KDE.
 * • **Futurista** — um HUD: menu circular no centro que gira por categoria e
 *   abre as aplicações em leque, cercado por telemetria real da máquina e pelo
 *   contexto vivo dos outros aplicativos.
 *
 * Os dois modos compartilham as mesmas janelas e o mesmo registro de
 * aplicações — não são telas diferentes, são leituras diferentes do mesmo
 * sistema.
 */

import { globalEventBus } from '../../../paje-ui/js/core/EventBus.js';
window[Symbol.for('paje.eventBus')] = globalEventBus;
import { PajeToast } from '../../../paje-ui/js/components/PajeToast.js';
import '../../../paje-ui/js/components/PajeSymbol.js';

import { discoverApi, configured } from '../../../paje-ui/js/core/Api.js';
import { desktopState, WALLPAPERS } from './services/DesktopState.js';
import { loadNative } from './services/AppRegistry.js';
import { monitor } from './services/SystemMonitor.js';
import { agent } from './services/Agent.js';
import { windows } from './services/WindowManager.js';
import { appById, APPS } from './services/AppRegistry.js';

import './components/PajeWindows.js';
import './components/PajePanel.js';
import './components/PajeTopbar.js';
import './components/TriboHardware.js';
import './components/PajeDockSettings.js';
import './components/PajeSearch.js';
import './components/PajeLauncher.js';
import './components/PajeRadial.js';
import './components/PajeHud.js';
import './components/PajeSettings.js';

/** De quanto em quanto tempo o HUD relê o estado dos outros aplicativos. */
const CONTEXT_MS = 6000;

export class PajeDesktop {
  constructor() {
    this.root = document.querySelector('.paje-desktop');

    this.applyTheme();
    this.applyWallpaper();
    this.applyMode();

    this.bindState();
    this.bindShortcuts();
    this.bindDesktopIcons();
    window.addEventListener('paje:locale-change',()=>{for(const button of document.querySelectorAll('#paje-desktop-icons [data-app]')){const app=appById(button.dataset.app);if(app)button.lastElementChild.textContent=app.name;}});

    // Achar o backend antes de medir: servido por ele, é a própria origem;
    // vindo de um servidor de arquivos, ele está noutra porta.
    if (location.protocol !== 'https:') discoverApi().then(() => {
      monitor.start();
      // O agente adota o modelo escolhido no painel de controle.
      if (configured('services')) agent.syncFromCatalog();

      // Os programas da máquina entram no menu assim que o backend os lista.
      if (configured('native')) loadNative().then(lista => {
        if (lista.length) globalEventBus.emit('paje:nativos', { total: lista.length });
      });
    });
    setInterval(() => globalEventBus.emit('paje:context-changed'), CONTEXT_MS);
  }

  /* -------------------------------- aparência -------------------------------- */

  appOrigin() {
    return location.protocol === 'https:' ? `https://${location.hostname}:8446` : 'http://127.0.0.1:8001';
  }

  postWallpaperMessage(payload) {
    const frame = document.querySelector('#paje-surface > .paje-live-wallpaper');
    if (!frame?.contentWindow) return;
    try {
      frame.contentWindow.postMessage(payload, this.appOrigin());
    } catch { /* iframe ainda carregando */ }
  }

  syncWallpaperState() {
    this.postWallpaperMessage({
      type: 'tribo:wallpaper:config',
      theme: desktopState.get('theme'),
      mode: desktopState.get('mode')
    });
    this.postWallpaperMessage({
      type: 'tribo:wallpaper:state',
      active: !document.hidden
    });
  }

  stopWallpaperIdleWatcher() {
    clearTimeout(this._wpIdleTimer);
    this._wpIdleTimer = null;
    if (this._wpIdleHandler) {
      for (const ev of ['pointermove', 'mousedown', 'keydown', 'wheel', 'touchstart']) {
        window.removeEventListener(ev, this._wpIdleHandler, true);
      }
      this._wpIdleHandler = null;
    }
  }

  async mountLiveWallpaper(surface, animId) {
    const existing = surface.querySelector(':scope > .paje-live-wallpaper');
    const origin = this.appOrigin();
    let entry = 'index.html';
    let query = '?mode=wallpaper';
    let hash = '';
    try {
      const res = await fetch(`${origin}/app/${encodeURIComponent(animId)}/wallpaper.json`, { cache: 'no-store' });
      if (res.ok) {
        const meta = await res.json();
        if (typeof meta.entrada === 'string' && !meta.entrada.includes('..')) entry = meta.entrada;
        if (typeof meta.query === 'string') query = meta.query;
        if (typeof meta.hash === 'string') hash = meta.hash;
      }
    } catch { /* usa entrada padrão do protocolo desktop.wallpaper */ }
    if (desktopState.get('animatedWallpaper') !== animId) return;
    const url = `${origin}/app/${encodeURIComponent(animId)}/${entry}${query}${hash}`;
    if (existing && existing.dataset.app === animId && existing.src === url) {
      existing.style.opacity = '1';
      this.syncWallpaperState();
      return;
    }
    existing?.remove();
    const frame = document.createElement('iframe');
    frame.className = 'paje-live-wallpaper';
    frame.dataset.app = animId;
    frame.title = 'Papel de parede animado';
    frame.setAttribute('aria-hidden', 'true');
    frame.setAttribute('tabindex', '-1');
    frame.sandbox = 'allow-scripts allow-same-origin';
    frame.referrerPolicy = 'no-referrer';
    frame.style.transition = 'opacity .75s ease';
    frame.style.opacity = '0';
    frame.onload = () => {
      this.syncWallpaperState();
      requestAnimationFrame(() => { frame.style.opacity = '1'; });
    };
    frame.src = url;
    surface.prepend(frame);
  }

  async applyWallpaper() {
    document.body.style.setProperty('--paje-wallpaper', `url('${desktopState.wallpaperUrl}')`);
    const surface = document.querySelector('#paje-surface');
    if (!surface) return;
    this.stopWallpaperIdleWatcher();

    const animId = desktopState.get('animatedWallpaper') || '';
    const mode = desktopState.get('animatedWallpaperMode') || (animId ? 'always' : 'off');
    const existing = surface.querySelector(':scope > .paje-live-wallpaper');

    if (!animId || mode === 'off') {
      existing?.remove();
      return;
    }

    if (mode === 'always') {
      await this.mountLiveWallpaper(surface, animId);
      return;
    }

    // Modo por ociosidade: mantém papel de parede estático enquanto o usuário mexe;
    // ativa o animado somente após N segundos sem atividade.
    existing?.remove();
    const idleMs = Math.max(10, Number(desktopState.get('animatedWallpaperIdleSec') || 60)) * 1000;
    const armIdle = () => {
      clearTimeout(this._wpIdleTimer);
      const cur = surface.querySelector(':scope > .paje-live-wallpaper');
      if (cur) cur.remove();
      this._wpIdleTimer = setTimeout(() => {
        if (desktopState.get('animatedWallpaper') === animId && desktopState.get('animatedWallpaperMode') === 'idle') {
          this.mountLiveWallpaper(surface, animId);
        }
      }, idleMs);
    };
    this._wpIdleHandler = armIdle;
    for (const ev of ['pointermove', 'mousedown', 'keydown', 'wheel', 'touchstart']) {
      window.addEventListener(ev, this._wpIdleHandler, { capture: true, passive: true });
    }
    armIdle();
  }

  applyTheme() {
    document.documentElement.setAttribute('data-theme', desktopState.get('theme'));
    this.syncWallpaperState();
  }

  applyMode() {
    const mode = desktopState.get('mode');
    if (!this.root) return;

    this.root.dataset.mode = mode;
    // A troca de modo é um gesto: a classe dispara a animação de entrada.
    this.root.classList.add('is-switching');
    setTimeout(() => this.root.classList.remove('is-switching'), 700);
  }

  bindState() {
    desktopState.subscribe('theme', () => this.applyTheme());
    desktopState.subscribe('wallpaper', () => this.applyWallpaper());
    desktopState.subscribe('animatedWallpaper', () => this.applyWallpaper());
    desktopState.subscribe('animatedWallpaperMode', () => this.applyWallpaper());
    desktopState.subscribe('animatedWallpaperIdleSec', () => this.applyWallpaper());

    desktopState.subscribe('mode', () => {
      this.applyMode();
      this.guardNative();
      this.syncWallpaperState();
    });
    document.addEventListener('visibilitychange', () => this.syncWallpaperState());

    // O HUD e os menus ficam embaixo de qualquer janela X — não há ordem de
    // empilhamento entre o navegador e o resto do sistema. Então, quando um
    // deles abre, as janelas nativas saem de cena até ele fechar.
    desktopState.subscribe('launcherOpen', () => this.guardNative());

  }

  guardNative() {
    const cobrindo = desktopState.get('mode') === 'futurista'
      || desktopState.get('launcherOpen');

    windows.hideNative(cobrindo);
  }

  /* ------------------------- ícones da área de trabalho ------------------------- */

  bindDesktopIcons() {
    const host = document.querySelector('#paje-desktop-icons');
    if (!host) return;

    this.renderIcons();
    document.querySelector('#paje-surface')?.addEventListener('contextmenu', event => {
      if (event.target.closest('.paje-desk-icon')) return;
      event.preventDefault();
      this.cycleWallpaper();
    });
  }

  renderIcons() {
    const host = document.querySelector('#paje-desktop-icons');
    if(!host)return;
    host.innerHTML = APPS.map(app => `
      <button type="button" class="paje-desk-icon" data-app="${app.id}" style="--accent: ${app.accent}">
        <span class="paje-desk-icon-art">
          ${app.logo ? `<img src="${app.logo}" alt="" loading="lazy" />`
                     : `<paje-symbol name="${app.icon}" size="26"></paje-symbol>`}
        </span>
        <span></span>
      </button>
    `).join('');

    host.querySelectorAll('[data-app]').forEach(button => {
      button.lastElementChild.textContent=appById(button.dataset.app).name;
      button.addEventListener('dblclick', () => windows.open(button.dataset.app));
      button.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') windows.open(button.dataset.app);
      });
    });

  }

  cycleWallpaper() {
    const current = WALLPAPERS.findIndex(item => item.id === desktopState.get('wallpaper'));
    const next = WALLPAPERS[(current + 1) % WALLPAPERS.length];

    desktopState.set('wallpaper', next.id);
    PajeToast.show({ type: 'info', title: 'Papel de parede', message: next.label });
  }

  /* -------------------------------- atalhos -------------------------------- */

  bindShortcuts() {
    bindArrows(document,windows,null,()=>{
      if(desktopState.get('dockCompact'))window.dispatchEvent(new Event('paje:search-toggle'));
      else desktopState.toggle('launcherOpen');
    });
    window.addEventListener('keydown', (event) => {
      const target = event.target;
      const typing = target instanceof HTMLElement
        && (target.matches('input, textarea, select') || target.isContentEditable);

      if ((event.ctrlKey || event.metaKey) && event.code==='Space') {
        event.preventDefault();return window.dispatchEvent(new Event('paje:search-toggle'));
      }
      if (event.key === 'F12') {
        event.preventDefault();
        return desktopState.toggleMode();
      }

      if (event.altKey && event.key === 'Tab') {
        event.preventDefault();
        return this.cycleWindows(event.shiftKey ? -1 : 1);
      }

      if (typing) return;

      if (event.key === 'Escape') {
        if (desktopState.get('launcherOpen')) return desktopState.set('launcherOpen', false);
        if (desktopState.get('mode') === 'futurista') return desktopState.set('mode', 'desktop');
      }

      if (event.ctrlKey && event.altKey && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        windows.minimizeAll();
      }

      // Ctrl+vírgula abre a administração, como em qualquer sistema.
      if (event.ctrlKey && event.key === ',') {
        event.preventDefault();
        window.dispatchEvent(new Event('tribo:settings'));
      }
    });
  }

  cycleWindows(step) {
    const open = windows.windows.filter(w=>w.space===windows.space);
    if (open.length < 2) return;

    const index = open.findIndex(win => win.id === windows.activeId);
    const next = (index + step + open.length) % open.length;
    windows.focus(open[next].id);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if(location.protocol==='https:'){
    const store=appById('loja');
    store.openOnDevice=()=>openOnDevice('loja',store.name);
  }
  window.pajeDesktop = new PajeDesktop();
  // Signal only after the first desktop frame is actually drawn.
  const ready = () => location.protocol !== 'https:' && requestAnimationFrame(() => requestAnimationFrame(() =>
    fetch('/api/boot/ready',{method:'POST',headers:{'X-Tribo-Boot':'ready'}}).catch(()=>{})));
  const wallpaper = new Image();
  wallpaper.onload = ready;
  wallpaper.onerror = ready;
  wallpaper.src = desktopState.wallpaperUrl;
  if(wallpaper.complete) ready();


  // Abrir uma aplicação por endereço: ?app=saci
  const requested = new URLSearchParams(location.search).get('app');
  if (requested && appById(requested)) windows.open(requested);
  registerWebApps().then(()=>import('./services/WindowSync.js')).then(m=>m.connect(windows,registerWebApps)).catch(console.warn);
  if(location.protocol==='http:' && location.port==='8000')listenForLaunch();
  setInterval(()=>{
    if(!document.hidden){
      registerWebApps().catch(console.warn);
      if(windows.windows.some(win=>win.appId==='loja'))graphicApps().catch(console.warn);
    }
  },5000);
  const refreshList=()=>Promise.all([registerWebApps(),graphicApps()]).catch(console.warn);
  window.addEventListener('tribo:refresh-apps',refreshList);
  desktopState.subscribe('launcherOpen',({value})=>{if(value)refreshList()});
  window.addEventListener("tribo:graphics-changed" ,()=>window.pajeDesktop.renderIcons());
  graphicApps().then(() => {
    if ((requested === 'terminal' || requested?.startsWith('externo-')) && appById(requested) && !windows.windows.some(w => w.appId === requested)) windows.open(requested);
  }).catch(console.warn);
});

window.addEventListener('message', async event => {
  if(event.data?.type==='paje:search-toggle'){
    const frame=[...document.querySelectorAll('.paje-windows iframe')].find(item=>item.contentWindow===event.source);
    if(frame&&new URL(frame.src,location.href).origin===event.origin)window.dispatchEvent(new Event('paje:search-toggle'));
    return;
  }
  const store = document.querySelector('iframe[src^="/loja/"]');
  if(await handleGraphicAction(event))return;
  if(event.data?.type==='paje:abrir-discos'){
    const frame=[...document.querySelectorAll('.paje-windows iframe')].find(f=>f.contentWindow===event.source);
    if(!frame)return;
    const url=new URL(frame.src,location.href);
    if(url.origin!==event.origin || !/^\/(?:live\/)?app\/saci\/index\.html$/.test(url.pathname) || event.origin!=='http://127.0.0.1:8001')return;
    await registerWebApps();
    if(appById('web-discos'))windows.open('web-discos');
    return;
  }
  if (store && event.source===store.contentWindow && event.origin===location.origin && event.data?.type==='tribo:catalog-changed') {
    await Promise.all([registerWebApps(),graphicApps()]);
    globalEventBus.emit('tribo:catalog-changed',event.data);
    return;
  }
  if (!store || event.source !== store.contentWindow || event.origin !== location.origin || event.data?.type !== 'saci:abrir-web') return;
  await registerWebApps();
  const entry=appById('web-'+event.data.id);
  if(entry) windows.open(entry.id);
});

let currentCatalog='', pendingCatalog;
function registerWebApps(){
  return pendingCatalog ??= refreshApps().finally(()=>{pendingCatalog=null;});
}
async function refreshApps() {
  const response=await fetch('/api/loja/apps');
  if(!response.ok)return;
  const {apps}=await response.json();
  const installed=apps.filter(app=>app.modo);
  const fingerprint=JSON.stringify(installed.map(a=>[a.id,a.nome,a.modo,a.git_instalado?.commit]));
  const ids=new Set(installed.map(app=>'web-'+app.id));
  for(const win of [...windows.windows]){
    if(win.appId.startsWith('web-') && !ids.has(win.appId))windows.removeWindow(win.id);
  }
  if(currentCatalog===fingerprint)return;
  for(let i=APPS.length-1;i>=0;i--){
    if(APPS[i].id.startsWith('web-')&&!installed.some(a=>'web-'+a.id===APPS[i].id))APPS.splice(i,1);
  }
  const prefix='http://127.0.0.1:'+(location.port==='8765'?'8766':'8001');
  for(const app of apps.filter(item=>item.modo && /^[a-z][a-z0-9-]*$/.test(item.id))) {
    const id='web-'+app.id;
    const url=prefix+(app.modo==='desenvolvimento'?'/live':'')+'/app/'+app.id+'/index.html';
    let entry=appById(id);
    if(!entry) {
      entry={id,multiWindow:app.id==='saci',name:app.id==='saci'?'Saci':app.id==='discos'?'Discos':app.nome,category:app.id==='discos'?'sistema':'ferramentas',icon:app.id==='saci'?'folder':app.id==='discos'?'disk':'package',accent:'#34776b',logo:app.id==='discos'?'/app/paje/icons/discos.svg':null,width:980,height:720};
      APPS.push(entry);
    }
    if(location.protocol==='https:'){
      const source=new URL('/app/'+app.id+'/index.html',location.href);
      source.port='8446';
      entry.url=source.href;
      entry.openOnDevice=()=>openOnDevice(app.id,app.nome);
    }else entry.url=url;
    const officialPages={"tribo-os--95a37114e4a640cb86b18c6c4b0c9aac":"logs","tribo-os--8e6f7fc32da7419b9ee162a591b4b1b6": "configuracoes", "tribo-os--a20bfd7463a04d7eae27f99e0e46a611": "ide", "tribo-os--f52ad22f99aa4c2f8925fe9708d228cc": "chat"};
    const page=officialPages[app.id];
    if(page && app.git_instalado?.publicador==='tribo-os'){
      entry.url='/app/paje/'+page+'/index.html';
    }
    // Keep the kiosk window identity when a catalog refresh changes its entry point.
    for(const win of windows.windows.filter(win=>win.appId===id && win.url!==entry.url)){
      win.url=entry.url;
      windows.emit();
    }
    const meta=app.git_instalado||app.git||{};
    entry.category=({'Sistema':'sistema','Desenvolvimento':'dev','Internet':'rede','Criação':'criacao','Multimídia':'midia'})[meta.categoria]||'ferramentas';
    entry.subtitle=meta.descricao||app.nome;
    entry.tags=[meta.categoria,...(meta.servicos||[])].filter(Boolean);
    entry.logo=page==='logs' && app.git_instalado?.publicador==='tribo-os' ? '/app/paje/logs/icon.svg' : appIcon(app)||art(id,app.nome,meta.servicos);
    entry.name=app.nome;
  }
  currentCatalog=fingerprint;
  window.pajeDesktop?.renderIcons();
  globalEventBus.emit('paje:nativos',{});
}

async function openOnDevice(id,name){
  try{
    const response=await fetch('/api/loja/apps/'+encodeURIComponent(id)+'/abrir',{method:'POST'});
    const result=await response.json();
    if(!response.ok||!result.opened)throw Error(result.detail||'Falha ao abrir a janela.');
    PajeToast.show({type:'info',title:'Tribo',message:name+' aberto.'});
  }catch(error){
    PajeToast.show({type:'error',title:'Tribo',message:error.message});
  }
}

async function listenForLaunch(){
  let delay=1250;
  try{
    const response=await fetch('/api/loja/apps/totem/receber',{method:'POST'});
    if(!response.ok){delay=5000;return;}
    const {ticket,id}=await response.json();
    if(!ticket)return;
    let opened=false;
    try{
      const native=id.startsWith('externo-');
      if(native)await graphicApps();
      else await registerWebApps();
      const app=appById(native || id==='loja' ? id : 'web-'+id);
      if(app && !document.querySelector('dialog[open] iframe[title="Tribo OS"]')){
        const win=windows.open(app.id);
        await new Promise(resolve=>requestAnimationFrame(resolve));
        opened=!!win && !win.minimized && !!document.querySelector('.paje-window[data-window="'+win.id+'"] iframe');
      }
    }finally{
      await fetch('/api/loja/apps/totem/confirmar/'+ticket+'?opened='+opened,{method:'POST'});
    }
  }catch{delay=5000;}
  finally{setTimeout(listenForLaunch,delay);}
}

import {bindFiles} from './services/FileHandlers.js';
bindFiles(windows,registerWebApps,globalEventBus);
import {startNotifications} from './services/Notifications.js';
startNotifications(windows);

// Apenas a sessão física inicia programas. O abridor normal sincroniza as janelas.
async function startSelectedApps() {
  const path='/api/settings/panel/profiles/startup';
  const response=await fetch(path+'/claim',{method:'POST'});
  if(!response.ok){
    if(![401,403,404].includes(response.status))console.warn('Inicialização',response.status);
    return;
  }
  const {items}=await response.json();
  if(!items.length)return;
  await Promise.all([registerWebApps(),graphicApps()]);
  const open=id=>windows.windows.some(win=>win.appId===id);
  for(const {id,delay} of items){
    if(open(id))continue;
    setTimeout(async()=>{
      try{
        if(delay){
          const check=await fetch(path,{cache:'no-store'});
          if(!check.ok)return;
          const config=await check.json();
          if(!config.apps[id]||!config.items.some(a=>a.id===id&&a.active))return;
        }
        if(!open(id)&&appById(id))windows.open(id);
      }catch(error){console.warn('Inicialização',id,error.message)}
    },delay*1000);
  }
}
if(location.origin==='http://127.0.0.1:8000'){
  globalEventBus.on('tribo:session-restored',()=>startSelectedApps().catch(console.warn));
}
