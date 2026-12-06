/**
 * Curupira — <curupira-toolbar>
 * Navegação, barra de endereço com sugestões e barra de favoritos.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml } from '../../../../paje-ui/js/core/format.js';
import { tabs } from '../services/TabManager.js';
import { browserStore } from '../services/BrowserStore.js';
import { curupiraState } from '../services/CurupiraState.js';
import { SCHEME, looksLikeUrl, toUrl, hostOf, kindOf } from '../services/Sites.js';

export class CurupiraToolbar extends PajeElement {
  constructor() {
    super();
    this.suggestions = [];
    this.highlighted = -1;
    this.editing = false;
  }

  render() {
    this.innerHTML = `
      <div class="cur-toolbar">
        <div class="cur-nav">
          <button type="button" class="cur-icon-btn" id="cur-back" title="Voltar (Alt+←)">
            <paje-symbol name="back" size="16"></paje-symbol>
          </button>
          <button type="button" class="cur-icon-btn" id="cur-forward" title="Avançar (Alt+→)">
            <paje-symbol name="forward" size="16"></paje-symbol>
          </button>
          <button type="button" class="cur-icon-btn" id="cur-reload" title="Recarregar (F5)">
            <paje-symbol name="refresh" size="16"></paje-symbol>
          </button>
          <button type="button" class="cur-icon-btn" id="cur-home" title="Página inicial">
            <paje-symbol name="home" size="16"></paje-symbol>
          </button>
        </div>

        <div class="cur-omnibox" id="cur-omnibox">
          <span class="cur-omni-badge" id="cur-omni-badge" title="Origem da página">
            <paje-symbol name="info" size="14"></paje-symbol>
          </span>
          <input type="text" id="cur-omni-input" spellcheck="false" autocomplete="off"
                 placeholder="Buscar no Saci OS ou digitar um endereço"
                 aria-label="Endereço e busca" />
          <button type="button" class="cur-icon-btn is-sm" id="cur-bookmark" title="Favoritar (Ctrl+D)">
            <paje-symbol name="star" size="15"></paje-symbol>
          </button>
        </div>

        <div class="cur-toolbar-actions">
          <button type="button" class="cur-icon-btn" id="cur-find" title="Buscar na página (Ctrl+F)">
            <paje-symbol name="search" size="15"></paje-symbol>
          </button>
          <button type="button" class="cur-icon-btn" id="cur-info" title="Informações da página">
            <paje-symbol name="view-details" size="15"></paje-symbol>
          </button>
          <button type="button" class="cur-icon-btn" id="cur-menu" title="Menu">
            <paje-symbol name="more" size="15"></paje-symbol>
          </button>
        </div>

        <div class="cur-suggestions" id="cur-suggestions" hidden></div>
        <div class="cur-menu" id="cur-menu-panel" hidden></div>
      </div>

      <div class="cur-bookmarks" id="cur-bookmarks"></div>
    `;
  }

  /* ------------------------------ barra de endereço ------------------------------ */

  syncAddress() {
    const input = this.querySelector('#cur-omni-input');
    const tab = tabs.active;
    if (!input || !tab || this.editing) return;

    input.value = tab.url;
    this.syncBadge(tab);
    this.syncBookmark(tab);
  }

  syncBadge(tab) {
    const badge = this.querySelector('#cur-omni-badge');
    if (!badge) return;

    const kinds = {
      internal: { icon: 'home', label: 'Página do Curupira', cls: 'is-internal' },
      app: { icon: 'view-grid', label: 'Aplicação do Saci OS · mesma origem', cls: 'is-app' },
      web: { icon: 'album', label: 'Site externo · exibido numa moldura', cls: 'is-web' }
    };

    const kind = kinds[kindOf(tab.url)] || kinds.web;
    badge.className = `cur-omni-badge ${kind.cls}`;
    badge.title = tab.incognito ? 'Trilha apagada · não entra no histórico' : kind.label;
    badge.innerHTML = `<paje-symbol name="${tab.incognito ? 'eye-off' : kind.icon}" size="14"></paje-symbol>`;
  }

  async syncBookmark(tab) {
    const button = this.querySelector('#cur-bookmark');
    if (!button) return;

    const marked = await browserStore.isBookmarked(tab.url);
    button.classList.toggle('is-on', marked);
    button.querySelector('paje-symbol')?.setAttribute('name', marked ? 'star-fill' : 'star');
  }

  syncNav() {
    const back = this.querySelector('#cur-back');
    const forward = this.querySelector('#cur-forward');
    if (back) back.disabled = !tabs.canBack();
    if (forward) forward.disabled = !tabs.canForward();
  }

  /** Aceita endereço ou termo: termo vai para a busca local. */
  submit(value) {
    const text = String(value).trim();
    if (!text) return;

    this.hideSuggestions();
    this.editing = false;
    this.querySelector('#cur-omni-input')?.blur();

    if (looksLikeUrl(text)) {
      tabs.navigate(toUrl(text));
    } else {
      tabs.navigate(`${SCHEME}busca?q=${encodeURIComponent(text)}`);
    }
  }

  async updateSuggestions(query) {
    const host = this.querySelector('#cur-suggestions');
    if (!host) return;

    const text = String(query).trim();
    if (!text) return this.hideSuggestions();

    const found = await browserStore.suggest(text);
    const rows = [...found];

    // A primeira linha é sempre o que acontece ao apertar Enter.
    rows.unshift(looksLikeUrl(text)
      ? { kind: 'url', title: toUrl(text), subtitle: 'Abrir endereço', url: toUrl(text), icon: 'forward' }
      : { kind: 'search', title: text, subtitle: 'Buscar no Saci OS', url: `${SCHEME}busca?q=${encodeURIComponent(text)}`, icon: 'search' });

    this.suggestions = rows;
    this.highlighted = 0;

    host.hidden = false;
    host.innerHTML = rows.map((row, index) => `
      <button type="button" class="cur-suggestion ${index === 0 ? 'is-highlighted' : ''}" data-index="${index}">
        <paje-symbol name="${row.icon}" size="15"></paje-symbol>
        <span class="cur-suggestion-text">
          <strong>${escapeHtml(row.title)}</strong>
          <span>${escapeHtml(row.subtitle)}</span>
        </span>
      </button>
    `).join('');

    host.querySelectorAll('[data-index]').forEach(button => {
      button.addEventListener('click', () => {
        const row = this.suggestions[Number(button.dataset.index)];
        this.hideSuggestions();
        this.editing = false;
        tabs.navigate(row.url);
      });
    });
  }

  hideSuggestions() {
    const host = this.querySelector('#cur-suggestions');
    if (host) {
      host.hidden = true;
      host.innerHTML = '';
    }
    this.suggestions = [];
    this.highlighted = -1;
  }

  moveHighlight(step) {
    if (!this.suggestions.length) return;

    this.highlighted = (this.highlighted + step + this.suggestions.length) % this.suggestions.length;
    this.querySelectorAll('.cur-suggestion').forEach((element, index) => {
      element.classList.toggle('is-highlighted', index === this.highlighted);
    });
  }

  /* -------------------------------- favoritos -------------------------------- */

  async renderBookmarks() {
    const host = this.querySelector('#cur-bookmarks');
    if (!host) return;

    host.hidden = !curupiraState.get('bookmarksBar');
    const items = await browserStore.bookmarks();

    host.innerHTML = items.map(item => `
      <button type="button" class="cur-bookmark" data-url="${escapeHtml(item.url)}" title="${escapeHtml(item.url)}">
        <paje-symbol name="${kindOf(item.url) === 'app' ? 'view-grid' : 'album'}" size="13"></paje-symbol>
        <span>${escapeHtml(item.title)}</span>
      </button>
    `).join('');

    host.querySelectorAll('[data-url]').forEach(button => {
      button.addEventListener('click', () => tabs.navigate(button.dataset.url));
      button.addEventListener('auxclick', (event) => {
        if (event.button !== 1) return;
        event.preventDefault();
        tabs.open(button.dataset.url, { background: true });
      });
    });
  }

  /* ---------------------------------- menu ---------------------------------- */

  toggleMenu() {
    const panel = this.querySelector('#cur-menu-panel');
    if (!panel) return;

    if (!panel.hidden) {
      panel.hidden = true;
      return;
    }

    const items = [
      { label: 'Nova aba', shortcut: 'Ctrl+T', action: () => tabs.open() },
      { label: 'Nova aba de trilha apagada', shortcut: 'Ctrl+Shift+N', action: () => tabs.open(undefined, { incognito: true }) },
      { separator: true },
      { label: 'Histórico', action: () => tabs.navigate(`${SCHEME}historico`) },
      { label: 'Favoritos', action: () => tabs.navigate(`${SCHEME}favoritos`) },
      { label: 'Configurações', action: () => tabs.navigate(`${SCHEME}config`) },
      { separator: true },
      {
        label: curupiraState.get('bookmarksBar') ? 'Ocultar barra de favoritos' : 'Mostrar barra de favoritos',
        shortcut: 'Ctrl+B',
        action: () => curupiraState.toggle('bookmarksBar')
      },
      { label: 'Buscar na página', shortcut: 'Ctrl+F', action: () => curupiraState.set('findOpen', true) },
      { separator: true },
      { label: 'Ampliar', shortcut: 'Ctrl++', action: () => globalEventBus.emit('curupira:zoom', 0.1) },
      { label: 'Reduzir', shortcut: 'Ctrl+-', action: () => globalEventBus.emit('curupira:zoom', -0.1) },
      { label: 'Tamanho original', shortcut: 'Ctrl+0', action: () => globalEventBus.emit('curupira:zoom', 0) },
      { separator: true },
      { label: 'Abrir fora do Saci OS', action: () => globalEventBus.emit('curupira:open-outside') },
      { label: 'Sobre o Curupira', action: () => tabs.navigate(`${SCHEME}sobre`) }
    ];

    panel.hidden = false;
    panel.innerHTML = items.map((item, index) => item.separator
      ? '<div class="cur-menu-sep"></div>'
      : `<button type="button" class="cur-menu-item" data-index="${index}">
           <span>${escapeHtml(item.label)}</span>
           ${item.shortcut ? `<kbd>${escapeHtml(item.shortcut)}</kbd>` : ''}
         </button>`).join('');

    panel.querySelectorAll('[data-index]').forEach(button => {
      button.addEventListener('click', () => {
        panel.hidden = true;
        items[Number(button.dataset.index)].action();
      });
    });
  }

  setupEvents() {
    const input = this.querySelector('#cur-omni-input');
    let debounce = null;

    this.listen(this.querySelector('#cur-back'), 'click', () => tabs.back());
    this.listen(this.querySelector('#cur-forward'), 'click', () => tabs.forward());
    this.listen(this.querySelector('#cur-reload'), 'click', () => tabs.reload());
    this.listen(this.querySelector('#cur-home'), 'click', async () => {
      const settings = await browserStore.settings();
      tabs.navigate(settings.homepage);
    });

    this.listen(input, 'focus', () => {
      this.editing = true;
      input.select();
    });

    this.listen(input, 'blur', () => {
      // Deixa o clique numa sugestão acontecer antes de fechar a lista.
      setTimeout(() => {
        this.editing = false;
        this.hideSuggestions();
        this.syncAddress();
      }, 140);
    });

    this.listen(input, 'input', () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => this.updateSuggestions(input.value), 120);
    });

    this.listen(input, 'keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        const chosen = this.suggestions[this.highlighted];
        return chosen ? (this.hideSuggestions(), this.editing = false, tabs.navigate(chosen.url)) : this.submit(input.value);
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        return this.moveHighlight(1);
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        return this.moveHighlight(-1);
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        this.hideSuggestions();
        this.editing = false;
        this.syncAddress();
        input.blur();
      }
    });

    this.listen(this.querySelector('#cur-bookmark'), 'click', async () => {
      const tab = tabs.active;
      if (!tab) return;
      await browserStore.toggleBookmark({ url: tab.url, title: tab.title });
      this.syncBookmark(tab);
      this.renderBookmarks();
    });

    this.listen(this.querySelector('#cur-find'), 'click', () => curupiraState.toggle('findOpen'));
    this.listen(this.querySelector('#cur-info'), 'click', () => {
      curupiraState.set('panel', curupiraState.get('panel') === 'info' ? null : 'info');
    });
    this.listen(this.querySelector('#cur-menu'), 'click', (event) => {
      event.stopPropagation();
      this.toggleMenu();
    });

    this.listen(document, 'pointerdown', (event) => {
      if (!this.contains(event.target)) {
        const panel = this.querySelector('#cur-menu-panel');
        if (panel) panel.hidden = true;
      }
    });

    globalEventBus.on('curupira:tabs', () => {
      this.syncAddress();
      this.syncNav();
    });
    globalEventBus.on('curupira:focus-address', () => {
      input.focus();
      input.select();
    });
    globalEventBus.on('curupira:bookmarks-changed', () => this.renderBookmarks());

    curupiraState.subscribe('bookmarksBar', () => this.renderBookmarks());

    this.syncAddress();
    this.syncNav();
    this.renderBookmarks();
  }
}

if (!customElements.get('curupira-toolbar')) {
  customElements.define('curupira-toolbar', CurupiraToolbar);
}
