/**
 * Boitatá — <boitata-stage>
 *
 * O palco de vídeo e a barra de transporte. Os ajustes de imagem do painel de
 * efeitos são aplicados aqui via filtros CSS, então o que se regula no painel
 * aparece na hora na tela.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml, formatDuration } from '../../../../paje-ui/js/core/format.js';
import { playback } from '../services/PlaybackEngine.js';
import { boitataState } from '../services/BoitataState.js';

/** Tempo sem mouse até a interface sumir sobre o vídeo. */
const IDLE_MS = 2600;

export class BoitataStage extends PajeElement {
  constructor() {
    super();
    this.idleTimer = null;
    this.scrubbing = false;
  }

  render() {
    this.innerHTML = `
      <div class="boi-stage" id="boi-stage">
        <div class="boi-screen" id="boi-screen">
          <img class="boi-frame" id="boi-frame" alt="" />
          <div class="boi-screen-empty" id="boi-screen-empty">
            <paje-symbol name="video" size="54"></paje-symbol>
            <p>Nenhuma mídia aberta</p>
            <span>Escolha um item na lista de reprodução.</span>
          </div>

          <div class="boi-subtitle" id="boi-subtitle" hidden></div>

          <button type="button" class="boi-center-play" id="boi-center-play" hidden title="Reproduzir">
            <paje-symbol name="play-fill" size="34"></paje-symbol>
          </button>

          <div class="boi-osd" id="boi-osd" hidden></div>
        </div>

        <div class="boi-controls" id="boi-controls">
          <div class="boi-seek-row">
            <span class="boi-time" id="boi-position">0:00</span>
            <div class="boi-seek" id="boi-seek" role="slider" tabindex="0"
                 aria-label="Posição" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
              <div class="boi-seek-track">
                <div class="boi-seek-loop" id="boi-seek-loop" hidden></div>
                <div class="boi-seek-fill" id="boi-seek-fill"></div>
                <div class="boi-seek-chapters" id="boi-seek-chapters"></div>
              </div>
            </div>
            <span class="boi-time" id="boi-duration">0:00</span>
          </div>

          <div class="boi-buttons">
            <div class="boi-buttons-left">
              <button type="button" class="boi-play" id="boi-toggle" title="Reproduzir/Pausar (Espaço)">
                <paje-symbol name="play-fill" size="16"></paje-symbol>
              </button>
              <button type="button" class="boi-icon-btn" id="boi-stop" title="Parar (S)">
                <paje-symbol name="stop" size="15"></paje-symbol>
              </button>
              <button type="button" class="boi-icon-btn" id="boi-prev" title="Anterior">
                <paje-symbol name="skip-back" size="16"></paje-symbol>
              </button>
              <button type="button" class="boi-icon-btn" id="boi-next" title="Próximo">
                <paje-symbol name="skip-forward" size="16"></paje-symbol>
              </button>
              <button type="button" class="boi-icon-btn" id="boi-frame-step" title="Quadro a quadro (E)">
                <paje-symbol name="chevron-right" size="16"></paje-symbol>
              </button>
              <span class="boi-chapter" id="boi-chapter"></span>
            </div>

            <div class="boi-buttons-right">
              <button type="button" class="boi-tag-btn" id="boi-loop-ab" title="Laço A→B (L)">A→B</button>
              <button type="button" class="boi-tag-btn" id="boi-rate" title="Velocidade">1.00×</button>
              <button type="button" class="boi-icon-btn" id="boi-random" title="Aleatório">
                <paje-symbol name="shuffle" size="15"></paje-symbol>
              </button>
              <button type="button" class="boi-icon-btn" id="boi-repeat" title="Repetir">
                <paje-symbol name="repeat" size="15"></paje-symbol>
              </button>
              <button type="button" class="boi-icon-btn" id="boi-mute" title="Volume (M)">
                <paje-symbol name="volume" size="15"></paje-symbol>
              </button>
              <div class="boi-volume" id="boi-volume" role="slider" tabindex="0"
                   aria-label="Volume" aria-valuemin="0" aria-valuemax="125" aria-valuenow="80">
                <div class="boi-volume-track"><div class="boi-volume-fill" id="boi-volume-fill"></div></div>
              </div>
              <span class="boi-volume-label" id="boi-volume-label">80%</span>
              <button type="button" class="boi-icon-btn" id="boi-fullscreen" title="Tela cheia (F)">
                <paje-symbol name="expand" size="15"></paje-symbol>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /* ----------------------------- apresentação ----------------------------- */

  syncMedia() {
    const media = playback.current;
    const frame = this.querySelector('#boi-frame');
    const empty = this.querySelector('#boi-screen-empty');

    if (!media) {
      frame.hidden = true;
      empty.hidden = false;
      this.querySelector('#boi-center-play').hidden = true;
      return;
    }

    frame.hidden = false;
    frame.src = media.poster;
    empty.hidden = true;

    this.renderChapters(media);
    this.syncSubtitle();
  }

  renderChapters(media) {
    const host = this.querySelector('#boi-seek-chapters');
    if (!host) return;

    host.innerHTML = (media.chapters || [])
      .filter(chapter => chapter.time > 0)
      .map(chapter => `<span class="boi-chapter-tick" style="left: ${(chapter.time / media.duration) * 100}%"
                             title="${escapeHtml(chapter.title)}"></span>`)
      .join('');
  }

  /** A legenda simulada muda com o capítulo, só para a trilha ser visível. */
  syncSubtitle() {
    const host = this.querySelector('#boi-subtitle');
    if (!host) return;

    const off = playback.subtitleTrack === 'sub-off';
    const chapter = playback.currentChapter;

    host.hidden = off || !chapter || !playback.playing;
    if (!host.hidden) {
      const delay = playback.subtitleDelay ? ` (${playback.subtitleDelay > 0 ? '+' : ''}${playback.subtitleDelay} ms)` : '';
      host.textContent = `[${chapter.title}]${delay}`;
    }
  }

  syncState() {
    const toggle = this.querySelector('#boi-toggle paje-symbol');
    if (toggle) toggle.setAttribute('name', playback.playing ? 'pause' : 'play-fill');

    const center = this.querySelector('#boi-center-play');
    if (center) center.hidden = !playback.current || playback.playing;

    this.querySelector('#boi-random')?.classList.toggle('is-active', playback.random);

    const repeat = this.querySelector('#boi-repeat');
    if (repeat) {
      repeat.classList.toggle('is-active', playback.repeat !== 'off');
      repeat.querySelector('paje-symbol')?.setAttribute('name', playback.repeat === 'one' ? 'repeat-one' : 'repeat');
    }

    const rate = this.querySelector('#boi-rate');
    if (rate) {
      rate.textContent = `${playback.rate.toFixed(2)}×`;
      rate.classList.toggle('is-active', playback.rate !== 1);
    }

    const loop = this.querySelector('#boi-loop-ab');
    if (loop) {
      const state = playback.loopA === null ? '' : (playback.loopB === null ? ' A' : ' A→B');
      loop.textContent = `A→B${state ? '' : ''}`;
      loop.classList.toggle('is-active', playback.loopA !== null);
      loop.title = playback.loopA === null
        ? 'Marcar início do laço (L)'
        : (playback.loopB === null ? 'Marcar fim do laço (L)' : 'Limpar laço (L)');
    }

    const volumeIcon = this.querySelector('#boi-mute paje-symbol');
    if (volumeIcon) {
      const level = playback.muted || playback.volume === 0
        ? 'volume-mute'
        : (playback.volume < 0.45 ? 'volume-low' : 'volume');
      volumeIcon.setAttribute('name', level);
    }

    const volume = playback.muted ? 0 : playback.volume;
    this.querySelector('#boi-volume-fill').style.width = `${(volume / 1.25) * 100}%`;
    this.querySelector('#boi-volume-label').textContent = `${Math.round(volume * 100)}%`;
    this.querySelector('#boi-volume').setAttribute('aria-valuenow', String(Math.round(volume * 100)));

    this.syncMedia();
    this.syncProgress();
  }

  syncProgress() {
    if (this.scrubbing) return;

    const media = playback.current;
    this.querySelector('#boi-seek-fill').style.width = `${playback.progress * 100}%`;
    this.querySelector('#boi-position').textContent = formatDuration(playback.position);
    this.querySelector('#boi-duration').textContent = formatDuration(playback.duration);
    this.querySelector('#boi-seek').setAttribute('aria-valuenow', String(Math.round(playback.progress * 100)));

    const chapter = this.querySelector('#boi-chapter');
    if (chapter) chapter.textContent = playback.currentChapter?.title || '';

    const loop = this.querySelector('#boi-seek-loop');
    if (loop && media) {
      const hasLoop = playback.loopA !== null && playback.loopB !== null;
      loop.hidden = !hasLoop;
      if (hasLoop) {
        loop.style.left = `${(playback.loopA / media.duration) * 100}%`;
        loop.style.width = `${((playback.loopB - playback.loopA) / media.duration) * 100}%`;
      }
    }

    this.syncSubtitle();
  }

  /** Filtros de imagem do painel de efeitos, aplicados ao quadro. */
  applyAdjustments() {
    const frame = this.querySelector('#boi-frame');
    if (!frame) return;

    if (!boitataState.get('adjustmentsOn')) {
      frame.style.filter = '';
      return;
    }

    const { brightness, contrast, saturation, hue } = boitataState.get('adjustments');
    frame.style.filter = [
      `brightness(${brightness}%)`,
      `contrast(${contrast}%)`,
      `saturate(${saturation}%)`,
      `hue-rotate(${hue}deg)`
    ].join(' ');
  }

  /** Aviso passageiro sobre o vídeo, como o OSD do VLC. */
  flash(message) {
    const osd = this.querySelector('#boi-osd');
    if (!osd) return;

    osd.textContent = message;
    osd.hidden = false;
    clearTimeout(this.osdTimer);
    this.osdTimer = setTimeout(() => { osd.hidden = true; }, 1400);
  }

  /* ------------------------------- interação ------------------------------- */

  bindSlider(selector, apply) {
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
  }

  /** Esconde a interface quando o mouse para sobre o vídeo em reprodução. */
  markActivity() {
    const stage = this.querySelector('#boi-stage');
    stage?.classList.remove('is-idle');

    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (playback.playing) stage?.classList.add('is-idle');
    }, IDLE_MS);
  }

  setupEvents() {
    this.listen(this.querySelector('#boi-toggle'), 'click', () => playback.toggle());
    this.listen(this.querySelector('#boi-center-play'), 'click', () => playback.toggle());
    this.listen(this.querySelector('#boi-stop'), 'click', () => playback.stop());
    this.listen(this.querySelector('#boi-prev'), 'click', () => playback.previous());
    this.listen(this.querySelector('#boi-next'), 'click', () => playback.next());
    this.listen(this.querySelector('#boi-frame-step'), 'click', () => playback.stepFrame(1));
    this.listen(this.querySelector('#boi-mute'), 'click', () => playback.toggleMute());
    this.listen(this.querySelector('#boi-random'), 'click', () => playback.toggleRandom());
    this.listen(this.querySelector('#boi-repeat'), 'click', () => playback.cycleRepeat());
    this.listen(this.querySelector('#boi-fullscreen'), 'click', () => globalEventBus.emit('boitata:fullscreen'));

    this.listen(this.querySelector('#boi-loop-ab'), 'click', () => {
      playback.markLoop();
      const message = playback.loopA === null
        ? 'Laço limpo'
        : (playback.loopB === null ? 'Ponto A marcado' : 'Laço A→B ativo');
      this.flash(message);
    });

    this.listen(this.querySelector('#boi-rate'), 'click', () => {
      const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2];
      const next = speeds[(speeds.indexOf(playback.rate) + 1) % speeds.length];
      playback.setRate(next);
      this.flash(`Velocidade ${next}×`);
    });

    this.listen(this.querySelector('#boi-screen'), 'dblclick', () => globalEventBus.emit('boitata:fullscreen'));
    this.listen(this.querySelector('#boi-screen'), 'click', (event) => {
      if (event.target.closest('#boi-center-play')) return;
      playback.toggle();
    });

    this.bindSlider('#boi-seek', (ratio) => {
      this.querySelector('#boi-seek-fill').style.width = `${ratio * 100}%`;
      this.querySelector('#boi-position').textContent = formatDuration(ratio * playback.duration);
      playback.seekRatio(ratio);
    });

    this.bindSlider('#boi-volume', (ratio) => playback.setVolume(ratio * 1.25));

    ['pointermove', 'pointerdown'].forEach(type => {
      this.listen(this.querySelector('#boi-stage'), type, () => this.markActivity());
    });

    globalEventBus.on('boitata:playback', ({ reason }) => {
      if (reason === 'tick') this.syncProgress();
      else this.syncState();
    });

    globalEventBus.on('boitata:osd', (message) => this.flash(message));

    boitataState.subscribe('adjustments', () => this.applyAdjustments());
    boitataState.subscribe('adjustmentsOn', () => this.applyAdjustments());

    this.syncState();
    this.applyAdjustments();
  }
}

if (!customElements.get('boitata-stage')) {
  customElements.define('boitata-stage', BoitataStage);
}
