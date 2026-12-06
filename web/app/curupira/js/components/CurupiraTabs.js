/**
 * Curupira — <curupira-tabs>
 * A tira de abas, com estado de carregamento e marca de trilha apagada.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml } from '../../../../paje-ui/js/core/format.js';
import { tabs } from '../services/TabManager.js';
import { curupiraState } from '../services/CurupiraState.js';
import { kindOf } from '../services/Sites.js';
import './CurupiraMark.js';

/** Símbolo da aba conforme o tipo de endereço. */
function tabIcon(tab) {
  if (tab.incognito) return 'eye-off';
  if (tab.error) return 'info';
  return { internal: 'home', app: 'view-grid', web: 'album' }[kindOf(tab.url)] || 'album';
}

export class CurupiraTabs extends PajeElement {
  render() {
    this.innerHTML = `
      <div class="cur-tabbar">
        <div class="cur-brand">
          <curupira-mark size="26"></curupira-mark>
        </div>

        <div class="cur-tabstrip" id="cur-tabstrip" role="tablist"></div>

        <div class="cur-tabbar-actions">
          <button type="button" class="cur-icon-btn" id="cur-new-incognito" title="Nova aba de trilha apagada (Ctrl+Shift+N)">
            <paje-symbol name="eye-off" size="15"></paje-symbol>
          </button>
          <button type="button" class="cur-icon-btn" id="cur-theme" title="Alternar tema">
            <paje-symbol name="theme" size="15"></paje-symbol>
          </button>
          <div class="cur-window-controls">
            <button type="button" class="cur-win-btn is-min" data-window="minimize" title="Minimizar"></button>
            <button type="button" class="cur-win-btn is-max" data-window="maximize" title="Maximizar"></button>
            <button type="button" class="cur-win-btn is-close" data-window="close" title="Fechar"></button>
          </div>
        </div>
      </div>
    `;

    this.renderTabs();
  }

  renderTabs() {
    const strip = this.querySelector('#cur-tabstrip');
    if (!strip) return;

    const closable = tabs.tabs.length > 1;

    strip.innerHTML = `
      ${tabs.tabs.map(tab => `
        <div class="cur-tab ${tab.id === tabs.activeId ? 'is-active' : ''} ${tab.incognito ? 'is-incognito' : ''}"
             data-tab="${tab.id}" role="tab" tabindex="0"
             aria-selected="${tab.id === tabs.activeId}" title="${escapeHtml(tab.title)}">
          <span class="cur-tab-icon">
            ${tab.loading
              ? '<span class="cur-spinner" aria-label="Carregando"></span>'
              : `<paje-symbol name="${tabIcon(tab)}" size="13"></paje-symbol>`}
          </span>
          <span class="cur-tab-label">${escapeHtml(tab.title)}</span>
          ${closable ? `<button type="button" class="cur-tab-close" data-close="${tab.id}" title="Fechar aba">✕</button>` : ''}
        </div>
      `).join('')}
      <button type="button" class="cur-tab-new" id="cur-new-tab" title="Nova aba (Ctrl+T)">+</button>
    `;

    this.bindTabs();
  }

  bindTabs() {
    this.querySelectorAll('.cur-tab').forEach(element => {
      this.listen(element, 'click', () => tabs.activate(element.dataset.tab));
      this.listen(element, 'keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          tabs.activate(element.dataset.tab);
        }
      });
      // Botão do meio fecha, como em qualquer navegador.
      this.listen(element, 'auxclick', (event) => {
        if (event.button !== 1) return;
        event.preventDefault();
        tabs.close(element.dataset.tab);
      });
    });

    this.querySelectorAll('.cur-tab-close').forEach(button => {
      this.listen(button, 'click', (event) => {
        event.stopPropagation();
        tabs.close(button.dataset.close);
      });
    });

    this.listen(this.querySelector('#cur-new-tab'), 'click', () => tabs.open());
  }

  setupEvents() {
    this.listen(this.querySelector('#cur-new-incognito'), 'click', () => tabs.open(undefined, { incognito: true }));
    this.listen(this.querySelector('#cur-theme'), 'click', () => {
      curupiraState.set('theme', curupiraState.get('theme') === 'dark' ? 'light' : 'dark');
    });

    this.querySelectorAll('[data-window]').forEach(button => {
      this.listen(button, 'click', () => globalEventBus.emit('curupira:window', button.dataset.window));
    });

    globalEventBus.on('curupira:tabs', () => this.renderTabs());
  }
}

if (!customElements.get('curupira-tabs')) {
  customElements.define('curupira-tabs', CurupiraTabs);
}
