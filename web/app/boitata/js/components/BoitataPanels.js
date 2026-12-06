/**
 * Boitatá — <boitata-panels>
 *
 * O dock administrativo, que é o que separa um player sério de um reprodutor
 * simples: informações técnicas da mídia, telemetria ao vivo, equalizador de
 * 10 bandas, ajustes de imagem e sincronia de trilhas.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml, formatDuration } from '../../../../paje-ui/js/core/format.js';
import { playback } from '../services/PlaybackEngine.js';
import { boitataState, EQ_BANDS, EQ_PRESETS } from '../services/BoitataState.js';

const TABS = [
  { id: 'info', label: 'Informações', icon: 'info' },
  { id: 'stats', label: 'Estatísticas', icon: 'waveform' },
  { id: 'equalizer', label: 'Equalizador', icon: 'sort' },
  { id: 'effects', label: 'Efeitos', icon: 'image' },
  { id: 'sync', label: 'Sincronia', icon: 'clock' }
];

/** Ajustes de imagem: rótulo, faixa e unidade. */
const ADJUSTMENTS = [
  { key: 'brightness', label: 'Brilho', min: 0, max: 200, unit: '%' },
  { key: 'contrast', label: 'Contraste', min: 0, max: 200, unit: '%' },
  { key: 'saturation', label: 'Saturação', min: 0, max: 300, unit: '%' },
  { key: 'hue', label: 'Matiz', min: -180, max: 180, unit: '°' },
  { key: 'gamma', label: 'Gama', min: 10, max: 300, unit: '%' }
];

function formatBytes(bytes) {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(unit === 0 ? 0 : 1).replace('.', ',')} ${units[unit]}`;
}

export class BoitataPanels extends PajeElement {
  render() {
    this.innerHTML = `
      <div class="boi-panels">
        <nav class="boi-tabs" id="boi-tabs" role="tablist">
          ${TABS.map(tab => `
            <button type="button" class="boi-tab" data-tab="${tab.id}" role="tab">
              <paje-symbol name="${tab.icon}" size="14"></paje-symbol>
              <span>${tab.label}</span>
            </button>
          `).join('')}
        </nav>
        <div class="boi-panel-body" id="boi-panel-body"></div>
      </div>
    `;
  }

  /* -------------------------------- painéis -------------------------------- */

  draw() {
    const host = this.querySelector('#boi-panel-body');
    if (!host) return;

    const active = boitataState.get('activePanel');
    this.querySelectorAll('.boi-tab').forEach(tab => {
      tab.classList.toggle('is-active', tab.dataset.tab === active);
    });

    switch (active) {
      case 'info': host.innerHTML = this.infoMarkup(); break;
      case 'equalizer': host.innerHTML = this.equalizerMarkup(); break;
      case 'effects': host.innerHTML = this.effectsMarkup(); break;
      case 'sync': host.innerHTML = this.syncMarkup(); break;
      default: host.innerHTML = this.statsMarkup(); break;
    }
  }

  row(label, value) {
    return `
      <div class="boi-row">
        <dt>${escapeHtml(label)}</dt>
        <dd>${value}</dd>
      </div>
    `;
  }

  infoMarkup() {
    const media = playback.current;
    if (!media) return '<p class="boi-panel-empty">Nenhuma mídia aberta.</p>';

    return `
      <section class="boi-panel-section">
        <h3>Geral</h3>
        <dl class="boi-rows">
          ${this.row('Título', escapeHtml(media.title))}
          ${this.row('Coleção', escapeHtml(media.collection))}
          ${this.row('Contêiner', escapeHtml(media.container))}
          ${this.row('Tamanho', formatBytes(media.size))}
          ${this.row('Duração', formatDuration(media.duration))}
        </dl>
      </section>

      <section class="boi-panel-section">
        <h3>Fluxo de vídeo</h3>
        <dl class="boi-rows">
          ${this.row('Codec', escapeHtml(media.videoCodec))}
          ${this.row('Resolução', `${media.width} × ${media.height}`)}
          ${this.row('Taxa de quadros', `${media.fps} fps`)}
          ${this.row('Taxa de bits', `${media.bitrate} kb/s`)}
          ${this.row('Proporção', '16:9')}
        </dl>
      </section>

      <section class="boi-panel-section">
        <h3>Fluxo de áudio</h3>
        <dl class="boi-rows">
          ${this.row('Codec', escapeHtml(media.audioCodec))}
          ${this.row('Amostragem', `${(media.sampleRate / 1000).toFixed(1).replace('.', ',')} kHz`)}
          ${this.row('Trilhas', String(media.audioTracks.length))}
        </dl>
      </section>

      <section class="boi-panel-section">
        <h3>Capítulos</h3>
        <div class="boi-chapters">
          ${(media.chapters || []).map(chapter => `
            <button type="button" class="boi-chapter-item" data-chapter="${chapter.time}">
              <span>${escapeHtml(chapter.title)}</span>
              <code>${formatDuration(chapter.time)}</code>
            </button>
          `).join('')}
        </div>
      </section>
    `;
  }

  statsMarkup() {
    const { stats } = playback;
    const media = playback.current;

    return `
      <section class="boi-panel-section">
        <h3>Entrada e demultiplexação</h3>
        <dl class="boi-rows">
          ${this.row('Bytes lidos', formatBytes(stats.demuxed))}
          ${this.row('Taxa de entrada', `${(stats.bitrate / 1000).toFixed(2).replace('.', ',')} Mb/s`)}
          ${this.row('Preenchimento do buffer', `${stats.buffer.toFixed(0)}%`)}
        </dl>
        <div class="boi-meter"><div class="boi-meter-fill" style="width: ${stats.buffer}%"></div></div>
      </section>

      <section class="boi-panel-section">
        <h3>Vídeo</h3>
        <dl class="boi-rows">
          ${this.row('Blocos decodificados', Math.round(stats.decodedVideo).toLocaleString('pt-BR'))}
          ${this.row('Quadros exibidos', Math.round(stats.displayed).toLocaleString('pt-BR'))}
          ${this.row('Quadros perdidos', `<span class="${stats.lost ? 'is-warn' : ''}">${stats.lost}</span>`)}
          ${this.row('Taxa de quadros', `${media ? media.fps * playback.rate : 0} fps`)}
        </dl>
      </section>

      <section class="boi-panel-section">
        <h3>Áudio</h3>
        <dl class="boi-rows">
          ${this.row('Blocos decodificados', Math.round(stats.decodedAudio).toLocaleString('pt-BR'))}
          ${this.row('Taxa de bits', `${stats.audioBitrate.toFixed(0)} kb/s`)}
          ${this.row('Amostras perdidas', '0')}
        </dl>
      </section>

      <p class="boi-panel-note">
        Telemetria sintetizada pelo motor de reprodução. Com o backend, os números vêm do processo real.
      </p>
    `;
  }

  equalizerMarkup() {
    const on = boitataState.get('equalizerOn');
    const { preamp, bands } = boitataState.get('equalizer');
    const preset = boitataState.get('equalizerPreset');

    return `
      <section class="boi-panel-section">
        <div class="boi-panel-head">
          <h3>Equalizador</h3>
          <label class="boi-switch">
            <input type="checkbox" id="boi-eq-on" ${on ? 'checked' : ''} />
            <span></span>
          </label>
        </div>

        <label class="boi-field">
          <span>Predefinição</span>
          <select class="paje-select" id="boi-eq-preset">
            ${Object.keys(EQ_PRESETS).map(name => `
              <option value="${name}" ${name === preset ? 'selected' : ''}>${name}</option>
            `).join('')}
            ${preset === 'Personalizado' ? '<option value="Personalizado" selected>Personalizado</option>' : ''}
          </select>
        </label>

        <div class="boi-eq ${on ? '' : 'is-off'}">
          <div class="boi-eq-band is-preamp">
            <input type="range" class="boi-eq-slider" id="boi-eq-preamp"
                   min="-20" max="20" step="1" value="${preamp}" orient="vertical" aria-label="Pré-amplificação" />
            <span class="boi-eq-value">${preamp > 0 ? '+' : ''}${preamp}</span>
            <span class="boi-eq-label">Pré</span>
          </div>

          ${bands.map((gain, index) => `
            <div class="boi-eq-band">
              <input type="range" class="boi-eq-slider" data-band="${index}"
                     min="-20" max="20" step="1" value="${gain}" orient="vertical"
                     aria-label="${EQ_BANDS[index]} Hz" />
              <span class="boi-eq-value">${gain > 0 ? '+' : ''}${gain}</span>
              <span class="boi-eq-label">${EQ_BANDS[index] >= 1000 ? `${EQ_BANDS[index] / 1000}k` : EQ_BANDS[index]}</span>
            </div>
          `).join('')}
        </div>

        <p class="boi-panel-note">Ganhos em dB. O processamento real fica a cargo do backend de áudio.</p>
      </section>
    `;
  }

  effectsMarkup() {
    const on = boitataState.get('adjustmentsOn');
    const values = boitataState.get('adjustments');
    const deinterlace = boitataState.get('deinterlace');

    return `
      <section class="boi-panel-section">
        <div class="boi-panel-head">
          <h3>Ajustes de imagem</h3>
          <label class="boi-switch">
            <input type="checkbox" id="boi-adj-on" ${on ? 'checked' : ''} />
            <span></span>
          </label>
        </div>

        <div class="boi-sliders ${on ? '' : 'is-off'}">
          ${ADJUSTMENTS.map(item => `
            <label class="boi-slider-row">
              <span class="boi-slider-label">${item.label}</span>
              <input type="range" data-adjust="${item.key}"
                     min="${item.min}" max="${item.max}" step="1" value="${values[item.key]}" />
              <output>${values[item.key]}${item.unit}</output>
            </label>
          `).join('')}
        </div>

        <button type="button" class="boi-text-btn" id="boi-adj-reset">
          <paje-symbol name="restore" size="13"></paje-symbol> Restaurar padrões
        </button>
      </section>

      <section class="boi-panel-section">
        <h3>Desentrelaçamento</h3>
        <label class="boi-field">
          <span>Modo</span>
          <select class="paje-select" id="boi-deinterlace">
            ${['auto', 'desligado', 'blend', 'bob', 'yadif', 'yadif (2×)'].map(mode => `
              <option value="${mode}" ${mode === deinterlace ? 'selected' : ''}>${mode}</option>
            `).join('')}
          </select>
        </label>
      </section>
    `;
  }

  syncMarkup() {
    return `
      <section class="boi-panel-section">
        <h3>Sincronia de trilhas</h3>

        <div class="boi-stepper-row">
          <span>Atraso do áudio</span>
          <div class="boi-stepper">
            <button type="button" data-delay="audio" data-step="-50">−</button>
            <output id="boi-audio-delay">${playback.audioDelay} ms</output>
            <button type="button" data-delay="audio" data-step="50">+</button>
          </div>
        </div>

        <div class="boi-stepper-row">
          <span>Atraso da legenda</span>
          <div class="boi-stepper">
            <button type="button" data-delay="subtitle" data-step="-50">−</button>
            <output id="boi-subtitle-delay">${playback.subtitleDelay} ms</output>
            <button type="button" data-delay="subtitle" data-step="50">+</button>
          </div>
        </div>

        <button type="button" class="boi-text-btn" id="boi-sync-reset">
          <paje-symbol name="restore" size="13"></paje-symbol> Zerar atrasos
        </button>
      </section>

      <section class="boi-panel-section">
        <h3>Trilhas</h3>
        <label class="boi-field">
          <span>Áudio</span>
          <select class="paje-select" id="boi-audio-track">
            ${(playback.current?.audioTracks || []).map(track => `
              <option value="${track.id}" ${track.id === playback.audioTrack ? 'selected' : ''}>${escapeHtml(track.label)}</option>
            `).join('')}
          </select>
        </label>
        <label class="boi-field">
          <span>Legenda</span>
          <select class="paje-select" id="boi-subtitle-track">
            ${(playback.current?.subtitleTracks || []).map(track => `
              <option value="${track.id}" ${track.id === playback.subtitleTrack ? 'selected' : ''}>${escapeHtml(track.label)}</option>
            `).join('')}
          </select>
        </label>
      </section>
    `;
  }

  /* ------------------------------- interação ------------------------------- */

  /** Escreve o valor do controle ao lado dele, sem redesenhar o painel. */
  showValue(input) {
    const output = input.parentElement?.querySelector('.boi-eq-value');
    if (!output) return;
    const value = Number(input.value);
    output.textContent = `${value > 0 ? '+' : ''}${value}`;
  }

  /** Mexer numa banda desfaz a predefinição corrente. */
  markCustomPreset() {
    const select = this.querySelector('#boi-eq-preset');
    if (!select || select.value === 'Personalizado') return;

    if (!select.querySelector('option[value="Personalizado"]')) {
      select.insertAdjacentHTML('beforeend', '<option value="Personalizado">Personalizado</option>');
    }
    select.value = 'Personalizado';
  }

  setupEvents() {
    this.querySelectorAll('.boi-tab').forEach(tab => {
      this.listen(tab, 'click', () => boitataState.set('activePanel', tab.dataset.tab));
    });

    this.listen(this, 'input', (event) => {
      const target = event.target;

      // Os controles do equalizador escrevem o rótulo no lugar: redesenhar o
      // painel no meio do arrasto interromperia o gesto.
      if (target.id === 'boi-eq-preamp') {
        this.showValue(target);
        return boitataState.set('equalizer', {
          ...boitataState.get('equalizer'),
          preamp: Number(target.value)
        });
      }

      if (target.dataset.band !== undefined) {
        this.showValue(target);
        this.markCustomPreset();
        return boitataState.setBand(Number(target.dataset.band), Number(target.value));
      }

      if (target.dataset.adjust) {
        const item = ADJUSTMENTS.find(entry => entry.key === target.dataset.adjust);
        // O valor ao lado acompanha o arrasto sem redesenhar o painel inteiro.
        target.parentElement.querySelector('output').textContent = `${target.value}${item.unit}`;
        return boitataState.patch('adjustments', { [target.dataset.adjust]: Number(target.value) });
      }
    });

    this.listen(this, 'change', (event) => {
      const target = event.target;

      if (target.id === 'boi-eq-on') return boitataState.set('equalizerOn', target.checked);
      if (target.id === 'boi-eq-preset') {
        boitataState.applyPreset(target.value);
        return this.draw();
      }
      if (target.id === 'boi-adj-on') return boitataState.set('adjustmentsOn', target.checked);
      if (target.id === 'boi-deinterlace') return boitataState.set('deinterlace', target.value);
      if (target.id === 'boi-audio-track') return playback.setTrack('audio', target.value);
      if (target.id === 'boi-subtitle-track') return playback.setTrack('subtitle', target.value);
    });

    this.listen(this, 'click', (event) => {
      const chapter = event.target.closest('[data-chapter]');
      if (chapter) return playback.jumpToChapter(Number(chapter.dataset.chapter));

      const delay = event.target.closest('[data-delay]');
      if (delay) {
        const kind = delay.dataset.delay;
        const current = kind === 'audio' ? playback.audioDelay : playback.subtitleDelay;
        playback.setDelay(kind, current + Number(delay.dataset.step));
        const output = this.querySelector(`#boi-${kind}-delay`);
        if (output) output.textContent = `${kind === 'audio' ? playback.audioDelay : playback.subtitleDelay} ms`;
        return;
      }

      if (event.target.closest('#boi-sync-reset')) {
        playback.setDelay('audio', 0);
        playback.setDelay('subtitle', 0);
        return this.draw();
      }

      if (event.target.closest('#boi-adj-reset')) {
        boitataState.resetAdjustments();
        return this.draw();
      }
    });

    boitataState.subscribe('activePanel', () => this.draw());
    boitataState.subscribe('equalizerOn', () => this.draw());

    globalEventBus.on('boitata:playback', ({ reason }) => {
      const active = boitataState.get('activePanel');
      // As estatísticas acompanham o tique; os demais painéis só a troca de mídia.
      if (active === 'stats') return this.draw();
      if (reason !== 'tick') this.draw();
    });

    this.draw();
  }
}

if (!customElements.get('boitata-panels')) {
  customElements.define('boitata-panels', BoitataPanels);
}
