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
import { PajeToast } from '../../../paje-ui/js/components/PajeToast.js';
import '../../../paje-ui/js/components/PajeSymbol.js';

import { discoverApi } from '../../../paje-ui/js/core/Api.js';
import { desktopState, WALLPAPERS } from './services/DesktopState.js';
import { loadNative } from './services/AppRegistry.js';
import { monitor } from './services/SystemMonitor.js';
import { agent } from './services/Agent.js';
import { windows } from './services/WindowManager.js';
import { appById, APPS } from './services/AppRegistry.js';

import './components/PajeWindows.js';
import './components/PajePanel.js';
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

    // Achar o backend antes de medir: servido por ele, é a própria origem;
    // vindo de um servidor de arquivos, ele está noutra porta.
    discoverApi().then(() => {
      monitor.start();
      // O agente adota o modelo escolhido no painel de controle.
      agent.syncFromCatalog();

      // Os programas da máquina entram no menu assim que o backend os lista.
      loadNative().then(lista => {
        if (lista.length) globalEventBus.emit('paje:nativos', { total: lista.length });
      });
    });
    setInterval(() => globalEventBus.emit('paje:context-changed'), CONTEXT_MS);
  }

  /* -------------------------------- aparência -------------------------------- */

  applyTheme() {
    document.documentElement.setAttribute('data-theme', desktopState.get('theme'));
  }

  applyWallpaper() {
    document.body.style.setProperty('--paje-wallpaper', `url('${desktopState.wallpaperUrl}')`);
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

    desktopState.subscribe('mode', () => {
      this.applyMode();
      this.guardNative();
    });

    // O HUD e os menus ficam embaixo de qualquer janela X — não há ordem de
    // empilhamento entre o navegador e o resto do sistema. Então, quando um
    // deles abre, as janelas nativas saem de cena até ele fechar.
    desktopState.subscribe('launcherOpen', () => this.guardNative());
    desktopState.subscribe('settingsOpen', () => this.guardNative());
  }

  guardNative() {
    const cobrindo = desktopState.get('mode') === 'futurista'
      || desktopState.get('launcherOpen')
      || desktopState.get('settingsOpen');

    windows.hideNative(cobrindo);
  }

  /* ------------------------- ícones da área de trabalho ------------------------- */

  bindDesktopIcons() {
    const host = document.querySelector('#paje-desktop-icons');
    if (!host) return;

    host.innerHTML = APPS.map(app => `
      <button type="button" class="paje-desk-icon" data-app="${app.id}" style="--accent: ${app.accent}">
        <span class="paje-desk-icon-art">
          ${app.logo ? `<img src="${app.logo}" alt="" loading="lazy" />`
                     : `<paje-symbol name="${app.icon}" size="26"></paje-symbol>`}
        </span>
        <span>${app.name}</span>
      </button>
    `).join('');

    host.querySelectorAll('[data-app]').forEach(button => {
      button.addEventListener('dblclick', () => windows.open(button.dataset.app));
      button.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') windows.open(button.dataset.app);
      });
    });

    // Trocar o papel de parede pelo menu de contexto da área de trabalho.
    document.querySelector('#paje-surface')?.addEventListener('contextmenu', (event) => {
      if (event.target.closest('.paje-desk-icon')) return;
      event.preventDefault();
      this.cycleWallpaper();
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
    window.addEventListener('keydown', (event) => {
      const target = event.target;
      const typing = target instanceof HTMLElement
        && (target.matches('input, textarea, select') || target.isContentEditable);

      if (event.key === 'F12') {
        event.preventDefault();
        return desktopState.toggleMode();
      }

      // Super abre o menu, como em qualquer desktop.
      if (event.key === 'Meta' && !typing) {
        event.preventDefault();
        return desktopState.toggle('launcherOpen');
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
        desktopState.toggle('settingsOpen');
      }
    });
  }

  cycleWindows(step) {
    const open = windows.windows;
    if (open.length < 2) return;

    const index = open.findIndex(win => win.id === windows.activeId);
    const next = (index + step + open.length) % open.length;
    windows.focus(open[next].id);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.pajeDesktop = new PajeDesktop();

  // Abrir uma aplicação por endereço: ?app=saci
  const requested = new URLSearchParams(location.search).get('app');
  if (requested && appById(requested)) windows.open(requested);
});
