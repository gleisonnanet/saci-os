/**
 * Boitatá — <boitata-playlist>
 * Lista de reprodução e as coleções da biblioteca.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml, formatDuration, pluralize } from '../../../../paje-ui/js/core/format.js';
import { mediaLibrary } from '../services/MediaLibrary.js';
import { playback } from '../services/PlaybackEngine.js';

export class BoitataPlaylist extends PajeElement {
  render() {
    this.innerHTML = `
      <div class="boi-playlist">
        <header class="boi-playlist-head">
          <h2>Lista de reprodução</h2>
          <span id="boi-playlist-count"></span>
        </header>
        <div class="boi-playlist-items" id="boi-playlist-items"></div>
        <footer class="boi-playlist-foot">
          <button type="button" class="boi-text-btn" id="boi-playlist-restore">
            <paje-symbol name="restore" size="13"></paje-symbol> Restaurar lista
          </button>
        </footer>
      </div>
    `;
  }

  async refresh() {
    const items = await mediaLibrary.playlist();
    const host = this.querySelector('#boi-playlist-items');
    const count = this.querySelector('#boi-playlist-count');
    if (!host) return;

    // O motor toca a partir desta mesma lista.
    playback.playlist = items;
    if (playback.index === -1 && items.length) {
      playback.index = 0;
      playback.openCurrent();
    }

    if (count) {
      const total = items.reduce((sum, item) => sum + item.duration, 0);
      count.textContent = `${pluralize(items.length, 'mídia', 'mídias')} · ${formatDuration(total)}`;
    }

    host.innerHTML = items.map((item, index) => `
      <div class="boi-playlist-item ${item.id === playback.current?.id ? 'is-current' : ''}"
           data-media="${item.id}" tabindex="0">
        <span class="boi-playlist-index">${index + 1}</span>
        <span class="boi-playlist-thumb"><img src="${escapeHtml(item.poster)}" alt="" loading="lazy" /></span>
        <span class="boi-playlist-names">
          <strong>${escapeHtml(item.title)}</strong>
          <span>${escapeHtml(item.collection)} · ${item.width}×${item.height} · ${escapeHtml(item.videoCodec)}</span>
        </span>
        <span class="boi-playlist-duration">${formatDuration(item.duration)}</span>
        <button type="button" class="boi-playlist-remove" data-remove="${item.id}" title="Remover da lista">
          <paje-symbol name="close" size="12"></paje-symbol>
        </button>
      </div>
    `).join('');
  }

  syncCurrent() {
    this.querySelectorAll('.boi-playlist-item').forEach(item => {
      item.classList.toggle('is-current', item.dataset.media === playback.current?.id);
    });
  }

  setupEvents() {
    this.listen(this, 'click', async (event) => {
      const remove = event.target.closest('[data-remove]');
      if (remove) {
        event.stopPropagation();
        await mediaLibrary.removeFromPlaylist(remove.dataset.remove);
        return this.refresh();
      }

      if (event.target.closest('#boi-playlist-restore')) {
        await mediaLibrary.restorePlaylist();
        return this.refresh();
      }

      const item = event.target.closest('[data-media]');
      if (item) playback.playMedia(item.dataset.media);
    });

    this.listen(this, 'keydown', (event) => {
      if (event.key !== 'Enter') return;
      const item = event.target.closest('[data-media]');
      if (item) playback.playMedia(item.dataset.media);
    });

    globalEventBus.on('boitata:playback', ({ reason }) => {
      if (reason !== 'tick') this.syncCurrent();
    });
    globalEventBus.on('boitata:library-changed', () => this.refresh());

    this.refresh();
  }
}

if (!customElements.get('boitata-playlist')) {
  customElements.define('boitata-playlist', BoitataPlaylist);
}
