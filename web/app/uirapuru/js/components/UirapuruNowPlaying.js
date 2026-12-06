/**
 * Uirapuru — <uirapuru-now-playing>
 * Painel direito: capa grande iluminando o fundo e a fila de reprodução.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml, formatDuration, pluralize } from '../../../../paje-ui/js/core/format.js';
import { player } from '../services/PlayerEngine.js';
import { uirapuruState } from '../services/UirapuruState.js';
import { coverMarkup, backdropStyle } from '../services/Covers.js';

export class UirapuruNowPlaying extends PajeElement {
  render() {
    this.innerHTML = '<div class="uira-np" id="uira-np"></div>';
  }

  draw() {
    const host = this.querySelector('#uira-np');
    if (!host) return;

    const track = player.current;

    if (!track) {
      host.innerHTML = `
        <div class="uira-np-empty">
          <paje-symbol name="album" size="40"></paje-symbol>
          <p>Nada tocando</p>
          <span>Escolha uma faixa para ver a capa e a fila aqui.</span>
        </div>
      `;
      return;
    }

    const upcoming = player.queue.slice(player.index + 1);

    host.innerHTML = `
      <div class="uira-np-glow" style="${backdropStyle(track)}"></div>

      <header class="uira-np-head">
        <span>${escapeHtml(player.context || 'Tocando agora')}</span>
        <button type="button" class="uira-icon-btn is-sm" id="uira-np-close" title="Fechar painel">
          <paje-symbol name="close" size="14"></paje-symbol>
        </button>
      </header>

      <div class="uira-np-cover">${coverMarkup(track, track.albumTitle)}</div>

      <div class="uira-np-info">
        <button type="button" class="uira-np-title" data-open-album="${track.albumId}">${escapeHtml(track.title)}</button>
        <button type="button" class="uira-np-artist" data-open-artist="${track.artistId}">${escapeHtml(track.artistName)}</button>
      </div>

      <div class="uira-np-actions">
        <button type="button" class="uira-ghost-btn ${track.liked ? 'is-liked' : ''}" data-like="${track.id}"
                title="${track.liked ? 'Remover das curtidas' : 'Curtir'}">
          <paje-symbol name="${track.liked ? 'heart-fill' : 'heart'}" size="16"></paje-symbol>
        </button>
        <button type="button" class="uira-ghost-btn" data-open-album="${track.albumId}" title="Ir para o álbum">
          <paje-symbol name="album" size="16"></paje-symbol>
        </button>
        <button type="button" class="uira-ghost-btn" id="uira-np-devices" title="Dispositivos de saída">
          <paje-symbol name="devices" size="16"></paje-symbol>
        </button>
      </div>

      <section class="uira-queue">
        <div class="uira-queue-head">
          <h3>A seguir</h3>
          <span>${upcoming.length ? pluralize(upcoming.length, 'faixa', 'faixas') : 'fim da fila'}</span>
        </div>

        <div class="uira-queue-list">
          ${upcoming.length ? upcoming.map(item => `
            <div class="uira-queue-item" data-queue-track="${item.id}" tabindex="0">
              <span class="uira-cover is-xs">${coverMarkup(item, item.albumTitle)}</span>
              <span class="uira-queue-names">
                <strong>${escapeHtml(item.title)}</strong>
                <span>${escapeHtml(item.artistName)}</span>
              </span>
              <span class="uira-queue-duration">${formatDuration(item.duration)}</span>
              <button type="button" class="uira-queue-remove" data-remove="${item.id}" title="Remover da fila">
                <paje-symbol name="close" size="12"></paje-symbol>
              </button>
            </div>
          `).join('') : '<p class="uira-queue-empty">A fila termina nesta faixa.</p>'}
        </div>
      </section>
    `;
  }

  setupEvents() {
    this.listen(this, 'click', (event) => {
      if (event.target.closest('#uira-np-close')) return uirapuruState.set('nowPlayingOpen', false);

      const remove = event.target.closest('[data-remove]');
      if (remove) {
        event.stopPropagation();
        return player.removeFromQueue(remove.dataset.remove);
      }

      const queued = event.target.closest('[data-queue-track]');
      if (queued) return player.jumpTo(queued.dataset.queueTrack);

      const like = event.target.closest('[data-like]');
      if (like) return globalEventBus.emit('uirapuru:like', { id: like.dataset.like });

      const album = event.target.closest('[data-open-album]');
      if (album) return uirapuruState.go('album', album.dataset.openAlbum);

      const artist = event.target.closest('[data-open-artist]');
      if (artist) return uirapuruState.go('artist', artist.dataset.openArtist);

      if (event.target.closest('#uira-np-devices')) {
        globalEventBus.emit('uirapuru:devices');
      }
    });

    globalEventBus.on('player:state', ({ reason }) => {
      // O tique de tempo não mexe na capa nem na fila.
      if (reason !== 'tick') this.draw();
    });
    globalEventBus.on('uirapuru:library-changed', () => this.draw());

    this.draw();
  }
}

if (!customElements.get('uirapuru-now-playing')) {
  customElements.define('uirapuru-now-playing', UirapuruNowPlaying);
}
