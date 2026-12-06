/**
 * Uirapuru — <uirapuru-player-bar>
 *
 * A barra persistente do rodapé: é ela que permanece em qualquer tela e que o
 * painel do Saci OS controlará. Todo o estado vem do PlayerEngine.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml, formatDuration } from '../../../../paje-ui/js/core/format.js';
import { player } from '../services/PlayerEngine.js';
import { uirapuruState } from '../services/UirapuruState.js';
import { coverMarkup } from '../services/Covers.js';

export class UirapuruPlayerBar extends PajeElement {
  constructor() {
    super();
    this.scrubbing = false;
  }

  render() {
    this.innerHTML = `
      <div class="uira-player">
        <div class="uira-player-track" id="uira-player-track"></div>

        <div class="uira-player-center">
          <div class="uira-transport">
            <button type="button" class="uira-icon-btn" id="uira-shuffle" title="Aleatório">
              <paje-symbol name="shuffle" size="16"></paje-symbol>
            </button>
            <button type="button" class="uira-icon-btn" id="uira-prev" title="Anterior">
              <paje-symbol name="skip-back" size="18"></paje-symbol>
            </button>
            <button type="button" class="uira-play" id="uira-toggle" title="Tocar">
              <paje-symbol name="play-fill" size="18"></paje-symbol>
            </button>
            <button type="button" class="uira-icon-btn" id="uira-next" title="Próxima">
              <paje-symbol name="skip-forward" size="18"></paje-symbol>
            </button>
            <button type="button" class="uira-icon-btn" id="uira-repeat" title="Repetir">
              <paje-symbol name="repeat" size="16"></paje-symbol>
            </button>
          </div>

          <div class="uira-progress">
            <span class="uira-time" id="uira-position">0:00</span>
            <div class="uira-bar" id="uira-seek" role="slider" tabindex="0"
                 aria-label="Posição da faixa" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
              <div class="uira-bar-track"><div class="uira-bar-fill" id="uira-seek-fill"></div></div>
            </div>
            <span class="uira-time" id="uira-duration">0:00</span>
          </div>
        </div>

        <div class="uira-player-right">
          <button type="button" class="uira-icon-btn" id="uira-queue-toggle" title="Fila de reprodução">
            <paje-symbol name="queue" size="16"></paje-symbol>
          </button>
          <button type="button" class="uira-icon-btn" id="uira-mute" title="Volume">
            <paje-symbol name="volume" size="16"></paje-symbol>
          </button>
          <div class="uira-bar is-volume" id="uira-volume" role="slider" tabindex="0"
               aria-label="Volume" aria-valuemin="0" aria-valuemax="100" aria-valuenow="80">
            <div class="uira-bar-track"><div class="uira-bar-fill" id="uira-volume-fill"></div></div>
          </div>
        </div>
      </div>
    `;
  }

  /* ----------------------------- apresentação ----------------------------- */

  syncTrack() {
    const host = this.querySelector('#uira-player-track');
    const track = player.current;
    if (!host) return;

    if (!track) {
      host.innerHTML = `
        <div class="uira-player-idle">
          <paje-symbol name="waveform" size="18"></paje-symbol>
          <span>Nada tocando</span>
        </div>
      `;
      return;
    }

    host.innerHTML = `
      <span class="uira-cover is-bar">${coverMarkup(track, track.albumTitle)}</span>
      <span class="uira-player-names">
        <button type="button" class="uira-player-title" data-open-album="${track.albumId}">${escapeHtml(track.title)}</button>
        <button type="button" class="uira-player-artist" data-open-artist="${track.artistId}">${escapeHtml(track.artistName)}</button>
      </span>
      <button type="button" class="uira-icon-btn is-sm ${track.liked ? 'is-liked' : ''}" data-like="${track.id}"
              title="${track.liked ? 'Remover das curtidas' : 'Curtir'}">
        <paje-symbol name="${track.liked ? 'heart-fill' : 'heart'}" size="15"></paje-symbol>
      </button>
    `;
  }

  syncState() {
    const toggle = this.querySelector('#uira-toggle paje-symbol');
    if (toggle) toggle.setAttribute('name', player.playing ? 'pause' : 'play-fill');

    this.querySelector('#uira-toggle')?.setAttribute('title', player.playing ? 'Pausar' : 'Tocar');
    this.querySelector('#uira-shuffle')?.classList.toggle('is-active', player.shuffle);

    const repeat = this.querySelector('#uira-repeat');
    if (repeat) {
      repeat.classList.toggle('is-active', player.repeat !== 'off');
      repeat.querySelector('paje-symbol')?.setAttribute('name', player.repeat === 'one' ? 'repeat-one' : 'repeat');
    }

    const volumeIcon = this.querySelector('#uira-mute paje-symbol');
    if (volumeIcon) {
      const level = player.muted || player.volume === 0 ? 'volume-mute' : (player.volume < 0.45 ? 'volume-low' : 'volume');
      volumeIcon.setAttribute('name', level);
    }

    const volumeFill = this.querySelector('#uira-volume-fill');
    if (volumeFill) volumeFill.style.width = `${(player.muted ? 0 : player.volume) * 100}%`;

    this.querySelector('#uira-queue-toggle')?.classList.toggle('is-active', uirapuruState.get('nowPlayingOpen'));

    this.syncTrack();
    this.syncProgress();
  }

  syncProgress() {
    if (this.scrubbing) return;

    const fill = this.querySelector('#uira-seek-fill');
    const position = this.querySelector('#uira-position');
    const duration = this.querySelector('#uira-duration');
    const seek = this.querySelector('#uira-seek');

    if (fill) fill.style.width = `${player.progress * 100}%`;
    if (position) position.textContent = formatDuration(player.position);
    if (duration) duration.textContent = formatDuration(player.duration);
    if (seek) seek.setAttribute('aria-valuenow', String(Math.round(player.progress * 100)));
  }

  /* ------------------------- barras arrastáveis ------------------------- */

  /**
   * Liga uma barra a um callback de razão 0..1, com clique e arrasto.
   * @param {string} selector
   * @param {(ratio: number) => void} apply
   */
  bindBar(selector, apply) {
    const bar = this.querySelector(selector);
    if (!bar) return;

    const ratioFrom = (event) => {
      const rect = bar.getBoundingClientRect();
      return Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    };

    const onMove = (event) => apply(ratioFrom(event));
    const onUp = (event) => {
      apply(ratioFrom(event));
      this.scrubbing = false;
      bar.classList.remove('is-scrubbing');
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
    };

    this.listen(bar, 'pointerdown', (event) => {
      event.preventDefault();
      this.scrubbing = true;
      bar.classList.add('is-scrubbing');
      apply(ratioFrom(event));
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
    });

    this.listen(bar, 'keydown', (event) => {
      const step = event.shiftKey ? 0.1 : 0.02;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        apply(Math.min(1, Number(bar.getAttribute('aria-valuenow')) / 100 + step));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        apply(Math.max(0, Number(bar.getAttribute('aria-valuenow')) / 100 - step));
      }
    });
  }

  setupEvents() {
    this.listen(this.querySelector('#uira-toggle'), 'click', () => player.toggle());
    this.listen(this.querySelector('#uira-prev'), 'click', () => player.previous());
    this.listen(this.querySelector('#uira-next'), 'click', () => player.next());
    this.listen(this.querySelector('#uira-shuffle'), 'click', () => {
      player.toggleShuffle();
      uirapuruState.set('shuffle', player.shuffle);
    });
    this.listen(this.querySelector('#uira-repeat'), 'click', () => {
      player.cycleRepeat();
      uirapuruState.set('repeat', player.repeat);
    });
    this.listen(this.querySelector('#uira-mute'), 'click', () => player.toggleMute());
    this.listen(this.querySelector('#uira-queue-toggle'), 'click', () => uirapuruState.toggle('nowPlayingOpen'));

    this.bindBar('#uira-seek', (ratio) => {
      const fill = this.querySelector('#uira-seek-fill');
      if (fill) fill.style.width = `${ratio * 100}%`;
      this.querySelector('#uira-position').textContent = formatDuration(ratio * player.duration);
      this.querySelector('#uira-seek').setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
      player.seekRatio(ratio);
    });

    this.bindBar('#uira-volume', (ratio) => {
      player.setVolume(ratio);
      uirapuruState.set('volume', ratio);
    });

    this.listen(this, 'click', (event) => {
      const like = event.target.closest('[data-like]');
      if (like) return globalEventBus.emit('uirapuru:like', { id: like.dataset.like });

      const album = event.target.closest('[data-open-album]');
      if (album) return uirapuruState.go('album', album.dataset.openAlbum);

      const artist = event.target.closest('[data-open-artist]');
      if (artist) return uirapuruState.go('artist', artist.dataset.openArtist);
    });

    globalEventBus.on('player:state', ({ reason }) => {
      if (reason === 'tick') this.syncProgress();
      else this.syncState();
    });

    globalEventBus.on('uirapuru:library-changed', () => this.syncTrack());
    uirapuruState.subscribe('nowPlayingOpen', () => this.syncState());

    this.syncState();
  }
}

if (!customElements.get('uirapuru-player-bar')) {
  customElements.define('uirapuru-player-bar', UirapuruPlayerBar);
}
