/**
 * Uirapuru — <uirapuru-sidebar>
 * Identidade do app, navegação principal e playlists da biblioteca.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml, pluralize } from '../../../../paje-ui/js/core/format.js';
import { uirapuruState } from '../services/UirapuruState.js';
import { musicLibrary } from '../services/MusicLibrary.js';
import './UirapuruMark.js';

const NAV = [
  { route: 'home', icon: 'home', label: 'Início' },
  { route: 'search', icon: 'search', label: 'Buscar' },
  { route: 'library', icon: 'library', label: 'Sua biblioteca' }
];

export class UirapuruSidebar extends PajeElement {
  render() {
    this.innerHTML = `
      <div class="uira-sidebar">
        <header class="uira-brand">
          <uirapuru-mark size="34"></uirapuru-mark>
          <div class="uira-brand-text">
            <strong>Uirapuru</strong>
            <span>Player de Música</span>
          </div>
        </header>

        <nav class="uira-nav">
          ${NAV.map(item => `
            <button type="button" class="uira-nav-item" data-route="${item.route}">
              <paje-symbol name="${item.icon}" size="18"></paje-symbol>
              <span class="uira-nav-label">${item.label}</span>
            </button>
          `).join('')}
        </nav>

        <div class="uira-sidebar-divider"></div>

        <button type="button" class="uira-nav-item is-liked" data-route="liked">
          <span class="uira-liked-badge"><paje-symbol name="heart-fill" size="14"></paje-symbol></span>
          <span class="uira-nav-label">Curtidas</span>
          <span class="uira-nav-count" id="uira-liked-count"></span>
        </button>

        <div class="uira-playlists">
          <div class="uira-playlists-head">
            <span>Playlists</span>
            <button type="button" class="uira-icon-btn is-sm" id="uira-new-playlist" title="Nova playlist">
              <paje-symbol name="plus" size="14"></paje-symbol>
            </button>
          </div>
          <div class="uira-playlist-list" id="uira-playlist-list"></div>
        </div>

        <footer class="uira-sidebar-foot" id="uira-library-stats"></footer>
      </div>
    `;
  }

  async refresh() {
    const [playlists, liked, stats] = await Promise.all([
      musicLibrary.playlists(),
      musicLibrary.liked(),
      musicLibrary.stats()
    ]);

    const list = this.querySelector('#uira-playlist-list');
    if (list) {
      list.innerHTML = playlists.map(playlist => `
        <button type="button" class="uira-playlist" data-playlist="${playlist.id}">
          <span class="uira-playlist-name">${escapeHtml(playlist.name)}</span>
          <span class="uira-playlist-meta">${pluralize(playlist.trackCount, 'faixa', 'faixas')}</span>
        </button>
      `).join('');

      list.querySelectorAll('[data-playlist]').forEach(button => {
        this.listen(button, 'click', () => uirapuruState.go('playlist', button.dataset.playlist));
      });
    }

    const count = this.querySelector('#uira-liked-count');
    if (count) count.textContent = liked.length ? String(liked.length) : '';

    const foot = this.querySelector('#uira-library-stats');
    if (foot) {
      foot.innerHTML = `
        <paje-symbol name="waveform" size="14"></paje-symbol>
        <span>${pluralize(stats.tracks, 'faixa', 'faixas')} · ${pluralize(stats.albums, 'álbum', 'álbuns')}</span>
      `;
    }

    this.syncActive();
  }

  syncActive() {
    const route = uirapuruState.get('route');
    this.querySelectorAll('[data-route]').forEach(item => {
      item.classList.toggle('is-active', item.dataset.route === route.name);
    });
    this.querySelectorAll('[data-playlist]').forEach(item => {
      item.classList.toggle('is-active', route.name === 'playlist' && item.dataset.playlist === route.id);
    });
  }

  setupEvents() {
    this.querySelectorAll('[data-route]').forEach(button => {
      this.listen(button, 'click', () => uirapuruState.go(button.dataset.route));
    });

    this.listen(this.querySelector('#uira-new-playlist'), 'click', () => {
      globalEventBus.emit('uirapuru:new-playlist');
    });

    uirapuruState.subscribe('route', () => this.syncActive());
    globalEventBus.on('uirapuru:library-changed', () => this.refresh());

    this.refresh();
  }
}

if (!customElements.get('uirapuru-sidebar')) {
  customElements.define('uirapuru-sidebar', UirapuruSidebar);
}
