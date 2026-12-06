/**
 * Iara — <iara-panel>
 * Painel lateral: a aba de geração e a de ajustes de imagem.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml } from '../../../../paje-ui/js/core/format.js';
import { iaraState, NEUTRAL_ADJUSTMENTS } from '../services/IaraState.js';
import { SIZES, STYLES, DEFAULT_NEGATIVE, randomSeed } from '../services/Workflows.js';

/** Controles de ajuste: rótulo, faixa, unidade. */
const ADJUSTMENTS = [
  { key: 'brightness', label: 'Brilho', min: 0, max: 200, unit: '%' },
  { key: 'contrast', label: 'Contraste', min: 0, max: 200, unit: '%' },
  { key: 'saturation', label: 'Saturação', min: 0, max: 300, unit: '%' },
  { key: 'hue', label: 'Matiz', min: -180, max: 180, unit: '°' },
  { key: 'blur', label: 'Desfoque', min: 0, max: 20, unit: 'px' },
  { key: 'sepia', label: 'Sépia', min: 0, max: 100, unit: '%' },
  { key: 'invert', label: 'Inverter', min: 0, max: 100, unit: '%' }
];

export class IaraPanel extends PajeElement {
  render() {
    this.innerHTML = `
      <div class="iara-panel">
        <nav class="iara-tabs" role="tablist">
          <button type="button" class="iara-tab" data-tab="gerar" role="tab">
            <paje-symbol name="waveform" size="14"></paje-symbol><span>Gerar</span>
          </button>
          <button type="button" class="iara-tab" data-tab="ajustes" role="tab">
            <paje-symbol name="image" size="14"></paje-symbol><span>Ajustes</span>
          </button>
        </nav>
        <div class="iara-panel-body" id="iara-panel-body"></div>
      </div>
    `;
  }

  draw() {
    const host = this.querySelector('#iara-panel-body');
    if (!host) return;

    const tab = iaraState.get('panelTab');
    this.querySelectorAll('.iara-tab').forEach(button => {
      button.classList.toggle('is-active', button.dataset.tab === tab);
    });

    host.innerHTML = tab === 'ajustes' ? this.adjustmentsMarkup() : this.generateMarkup();
  }

  /* ------------------------------- geração ------------------------------- */

  generateMarkup() {
    const settings = iaraState.get('settings');
    const busy = iaraState.get('status') !== 'ocioso';

    return `
      <section class="iara-section">
        <label class="iara-field">
          <span>Descrição</span>
          <textarea id="iara-prompt" class="iara-textarea" rows="5"
                    placeholder="uma onça pintada de perfil, geometria tribal…">${escapeHtml(settings.prompt)}</textarea>
        </label>

        <div class="iara-chips" id="iara-styles">
          ${STYLES.map(style => `
            <button type="button" class="iara-chip ${style.id === settings.style ? 'is-active' : ''}"
                    data-style="${style.id}">${escapeHtml(style.label)}</button>
          `).join('')}
        </div>

        <label class="iara-field">
          <span>Evitar</span>
          <textarea id="iara-negative" class="iara-textarea" rows="2">${escapeHtml(settings.negative)}</textarea>
        </label>
      </section>

      <section class="iara-section">
        <h3>Formato</h3>
        <label class="iara-field">
          <select id="iara-size" class="iara-select">
            ${SIZES.map(size => `
              <option value="${size.width}x${size.height}"
                      ${size.width === settings.width && size.height === settings.height ? 'selected' : ''}>
                ${escapeHtml(size.label)}
              </option>
            `).join('')}
          </select>
        </label>

        <div class="iara-row">
          <label class="iara-field is-inline">
            <span>Passos</span>
            <input type="number" id="iara-steps" class="iara-input" min="1" max="60" value="${settings.steps}" />
          </label>
          <label class="iara-field is-inline">
            <span>CFG</span>
            <input type="number" id="iara-cfg" class="iara-input" min="0" max="20" step="0.5" value="${settings.cfg}" />
          </label>
          <label class="iara-field is-inline">
            <span>Lote</span>
            <input type="number" id="iara-batch" class="iara-input" min="1" max="4" value="${settings.batch}" />
          </label>
        </div>

        <label class="iara-field">
          <span>Semente</span>
          <div class="iara-seed">
            <input type="number" id="iara-seed" class="iara-input" placeholder="aleatória"
                   value="${settings.seed ?? ''}" />
            <button type="button" class="iara-icon-btn is-sm" id="iara-seed-random" title="Sortear">
              <paje-symbol name="shuffle" size="14"></paje-symbol>
            </button>
            <button type="button" class="iara-icon-btn is-sm" id="iara-seed-clear" title="Limpar">
              <paje-symbol name="close" size="14"></paje-symbol>
            </button>
          </div>
          <small class="iara-hint">Repetir a semente com os mesmos parâmetros repete a imagem.</small>
        </label>
      </section>

      <div class="iara-panel-foot">
        <button type="button" class="iara-generate" id="iara-generate" ${busy ? 'disabled' : ''}>
          <paje-symbol name="play-fill" size="15"></paje-symbol>
          <span>${busy ? 'Gerando…' : 'Gerar imagem'}</span>
        </button>
      </div>
    `;
  }

  /* ------------------------------- ajustes ------------------------------- */

  adjustmentsMarkup() {
    const values = iaraState.get('adjustments');

    return `
      <section class="iara-section">
        <h3>Ajustes de imagem</h3>
        <p class="iara-hint">
          Aplicados ao desenho do canvas — o que aparece aqui é exatamente o que
          sai na exportação.
        </p>

        <div class="iara-sliders">
          ${ADJUSTMENTS.map(item => `
            <label class="iara-slider-row">
              <span class="iara-slider-label">${item.label}</span>
              <input type="range" data-adjust="${item.key}"
                     min="${item.min}" max="${item.max}" step="1" value="${values[item.key]}" />
              <output>${values[item.key]}${item.unit}</output>
            </label>
          `).join('')}
        </div>

        <button type="button" class="iara-text-btn" id="iara-adjust-reset">
          <paje-symbol name="restore" size="13"></paje-symbol> Restaurar neutros
        </button>
      </section>

      <div class="iara-panel-foot">
        <button type="button" class="iara-generate" id="iara-export">
          <paje-symbol name="download" size="15"></paje-symbol>
          <span>Exportar PNG</span>
        </button>
      </div>
    `;
  }

  /* ------------------------------- interação ------------------------------- */

  /** Lê os campos da aba de geração de uma vez. */
  collect() {
    const [width, height] = (this.querySelector('#iara-size')?.value || '768x768').split('x').map(Number);
    const seedValue = this.querySelector('#iara-seed')?.value;

    return {
      prompt: this.querySelector('#iara-prompt')?.value || '',
      negative: this.querySelector('#iara-negative')?.value || DEFAULT_NEGATIVE,
      style: iaraState.get('settings').style,
      width,
      height,
      steps: Number(this.querySelector('#iara-steps')?.value) || 8,
      cfg: Number(this.querySelector('#iara-cfg')?.value) || 1,
      batch: Number(this.querySelector('#iara-batch')?.value) || 1,
      seed: seedValue === '' ? null : Number(seedValue)
    };
  }

  save() {
    if (iaraState.get('panelTab') !== 'gerar') return;
    iaraState.set('settings', { ...iaraState.get('settings'), ...this.collect() });
  }

  setupEvents() {
    this.querySelectorAll('.iara-tab').forEach(button => {
      this.listen(button, 'click', () => {
        this.save();
        iaraState.set('panelTab', button.dataset.tab);
      });
    });

    this.listen(this, 'click', (event) => {
      const style = event.target.closest('[data-style]');
      if (style) {
        iaraState.set('settings', { ...iaraState.get('settings'), ...this.collect(), style: style.dataset.style });
        return this.draw();
      }

      if (event.target.closest('#iara-seed-random')) {
        const field = this.querySelector('#iara-seed');
        field.value = String(randomSeed());
        return this.save();
      }
      if (event.target.closest('#iara-seed-clear')) {
        this.querySelector('#iara-seed').value = '';
        return this.save();
      }
      if (event.target.closest('#iara-adjust-reset')) {
        iaraState.resetAdjustments();
        return this.draw();
      }
      if (event.target.closest('#iara-generate')) {
        this.save();
        return globalEventBus.emit('iara:generate', this.collect());
      }
      if (event.target.closest('#iara-export')) {
        return globalEventBus.emit('iara:export');
      }
    });

    this.listen(this, 'input', (event) => {
      const slider = event.target.closest('[data-adjust]');
      if (slider) {
        const item = ADJUSTMENTS.find(entry => entry.key === slider.dataset.adjust);
        // O valor ao lado acompanha o arrasto sem redesenhar o painel.
        slider.parentElement.querySelector('output').textContent = `${slider.value}${item.unit}`;
        iaraState.patch('adjustments', { [slider.dataset.adjust]: Number(slider.value) });
      }
    });

    this.listen(this, 'change', (event) => {
      if (event.target.matches('#iara-size, #iara-steps, #iara-cfg, #iara-batch, #iara-seed')) this.save();
    });

    // Ctrl+Enter gera, de qualquer campo do painel.
    this.listen(this, 'keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        this.save();
        globalEventBus.emit('iara:generate', this.collect());
      }
    });

    iaraState.subscribe('panelTab', () => this.draw());
    iaraState.subscribe('status', () => {
      if (iaraState.get('panelTab') === 'gerar') this.draw();
    });

    globalEventBus.on('iara:settings-applied', () => this.draw());

    this.draw();
  }
}

if (!customElements.get('iara-panel')) {
  customElements.define('iara-panel', IaraPanel);
}
