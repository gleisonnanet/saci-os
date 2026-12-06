/**
 * Uirapuru — <uirapuru-titlebar>
 * Barra de janela: navegação entre telas, busca global e controles de janela.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { uirapuruState } from '../services/UirapuruState.js';

export class UirapuruTitlebar extends PajeElement {
  render() {
    this.innerHTML = `
      <div class="uira-titlebar">
        <div class="uira-titlebar-nav">
          <button type="button" class="uira-icon-btn" id="uira-back" title="Voltar" disabled>
            <paje-symbol name="back" size="16"></paje-symbol>
          </button>
          <button type="button" class="uira-icon-btn" id="uira-home" title="Início">
            <paje-symbol name="home" size="16"></paje-symbol>
          </button>
        </div>

        <div class="uira-search">
          <paje-symbol name="search" size="15"></paje-symbol>
          <input type="search" id="uira-search-input" placeholder="O que você quer ouvir?"
                 autocomplete="off" spellcheck="false" aria-label="Buscar na biblioteca" />
          <button type="button" class="uira-search-clear" id="uira-search-clear" hidden title="Limpar">
            <paje-symbol name="close" size="13"></paje-symbol>
          </button>
        </div>

        <div class="uira-titlebar-actions">
          <button type="button" class="uira-icon-btn" id="uira-theme" title="Alternar tema">
            <paje-symbol name="theme" size="16"></paje-symbol>
          </button>
          <button type="button" class="uira-icon-btn" id="uira-now-playing" title="Painel de reprodução">
            <paje-symbol name="panel-right" size="16"></paje-symbol>
          </button>
          <div class="uira-window-controls">
            <button type="button" class="uira-win-btn is-min" data-window="minimize" title="Minimizar"></button>
            <button type="button" class="uira-win-btn is-max" data-window="maximize" title="Maximizar"></button>
            <button type="button" class="uira-win-btn is-close" data-window="close" title="Fechar"></button>
          </div>
        </div>
      </div>
    `;
  }

  setupEvents() {
    const input = this.querySelector('#uira-search-input');
    const clear = this.querySelector('#uira-search-clear');
    let debounce = null;

    this.listen(this.querySelector('#uira-back'), 'click', () => uirapuruState.back());
    this.listen(this.querySelector('#uira-home'), 'click', () => uirapuruState.go('home'));
    this.listen(this.querySelector('#uira-theme'), 'click', () => {
      uirapuruState.set('theme', uirapuruState.get('theme') === 'dark' ? 'light' : 'dark');
    });
    this.listen(this.querySelector('#uira-now-playing'), 'click', () => uirapuruState.toggle('nowPlayingOpen'));

    this.listen(input, 'input', () => {
      clear.hidden = !input.value;
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        uirapuruState.set('query', input.value);
        if (input.value.trim() && uirapuruState.get('route').name !== 'search') {
          uirapuruState.go('search');
        }
      }, 180);
    });

    this.listen(input, 'keydown', (event) => {
      if (event.key === 'Escape') {
        input.value = '';
        clear.hidden = true;
        uirapuruState.set('query', '');
        input.blur();
      }
    });

    this.listen(clear, 'click', () => {
      input.value = '';
      clear.hidden = true;
      uirapuruState.set('query', '');
      input.focus();
    });

    this.querySelectorAll('[data-window]').forEach(button => {
      this.listen(button, 'click', () => globalEventBus.emit('uirapuru:window', button.dataset.window));
    });

    globalEventBus.on('uirapuru:focus-search', () => {
      input.focus();
      input.select();
    });

    uirapuruState.subscribe('route', () => this.syncBack());
    this.syncBack();
  }

  syncBack() {
    const back = this.querySelector('#uira-back');
    if (back) back.disabled = !uirapuruState.canGoBack;
  }
}

if (!customElements.get('uirapuru-titlebar')) {
  customElements.define('uirapuru-titlebar', UirapuruTitlebar);
}
