/**
 * Curupira — Módulo principal
 *
 * Navegador do Saci OS. Como o sistema é feito de páginas web, navegar o
 * sistema é navegação de verdade: mesma origem, com título, histórico, busca
 * na página e inspeção do documento funcionando.
 */

import { globalEventBus } from '../../../paje-ui/js/core/EventBus.js';
import { PajeToast } from '../../../paje-ui/js/components/PajeToast.js';
import '../../../paje-ui/js/components/PajeSymbol.js';

import { curupiraState } from './services/CurupiraState.js';
import { browserStore } from './services/BrowserStore.js';
import { tabs } from './services/TabManager.js';
import { SCHEME } from './services/Sites.js';

import './components/CurupiraMark.js';
import './components/CurupiraTabs.js';
import './components/CurupiraToolbar.js';
import './components/CurupiraViewport.js';

export class CurupiraApp {
  constructor() {
    this.root = document.querySelector('.cur-app-window');

    this.bindLayout();
    this.bindShortcuts();

    this.applyTheme();
    this.start();
  }

  async start() {
    const settings = await browserStore.settings();
    // A primeira aba abre na página inicial configurada.
    tabs.open(settings.homepage || `${SCHEME}inicio`);
  }

  applyTheme() {
    document.documentElement.setAttribute('data-theme', curupiraState.get('theme'));
  }

  bindLayout() {
    curupiraState.subscribe('theme', () => this.applyTheme());

    curupiraState.subscribe('panel', ({ value }) => {
      this.root?.classList.toggle('is-panel-open', Boolean(value));
    });

    globalEventBus.on('curupira:window', (action) => {
      if (action === 'maximize') {
        this.root?.classList.toggle('is-maximized');
        return;
      }
      PajeToast.show({
        type: 'info',
        title: action === 'minimize' ? 'Minimizar' : 'Fechar',
        message: 'O gerenciador de janelas do Saci OS ainda será conectado.'
      });
    });
  }

  bindShortcuts() {
    window.addEventListener('keydown', (event) => {
      const target = event.target;
      const typing = target instanceof HTMLElement
        && (target.matches('input, textarea, select') || target.isContentEditable);

      const ctrl = event.ctrlKey || event.metaKey;

      if (ctrl && event.shiftKey && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        return tabs.open(undefined, { incognito: true });
      }
      if (ctrl && event.key.toLowerCase() === 't') {
        event.preventDefault();
        return tabs.open();
      }
      if (ctrl && event.key.toLowerCase() === 'w') {
        event.preventDefault();
        return tabs.close(tabs.activeId);
      }
      if (ctrl && event.key === 'Tab') {
        event.preventDefault();
        return tabs.cycle(event.shiftKey ? -1 : 1);
      }
      if (ctrl && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        return globalEventBus.emit('curupira:focus-address');
      }
      if (ctrl && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        return curupiraState.set('findOpen', true);
      }
      if (ctrl && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        const tab = tabs.active;
        if (!tab) return;
        return browserStore.toggleBookmark({ url: tab.url, title: tab.title })
          .then(() => globalEventBus.emit('curupira:bookmarks-changed'));
      }
      if (ctrl && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        return curupiraState.toggle('bookmarksBar');
      }
      if (ctrl && ['+', '=', '-', '0'].includes(event.key)) {
        event.preventDefault();
        const delta = event.key === '0' ? 0 : (event.key === '-' ? -0.1 : 0.1);
        return globalEventBus.emit('curupira:zoom', delta);
      }
      if (ctrl && event.key.toLowerCase() === 'h') {
        event.preventDefault();
        return tabs.navigate(`${SCHEME}historico`);
      }

      if (event.key === 'F5') {
        event.preventDefault();
        return tabs.reload();
      }
      if (event.altKey && event.key === 'ArrowLeft') {
        event.preventDefault();
        return tabs.back();
      }
      if (event.altKey && event.key === 'ArrowRight') {
        event.preventDefault();
        return tabs.forward();
      }

      if (typing) return;

      if (event.key === 'Escape' && curupiraState.get('findOpen')) {
        curupiraState.set('findOpen', false);
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.curupiraApp = new CurupiraApp();
});
