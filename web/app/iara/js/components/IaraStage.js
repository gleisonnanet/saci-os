/**
 * Iara — <iara-stage>
 *
 * O palco: um canvas de verdade. A imagem vem do ComfyUI (ou de um arquivo) e
 * os ajustes são aplicados no desenho, com `ctx.filter` — então o que se vê na
 * tela é exatamente o que sai na exportação, sem truque de CSS.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { iaraState } from '../services/IaraState.js';

export class IaraStage extends PajeElement {
  constructor() {
    super();
    /** @type {ImageBitmap|null} Pixels originais, nunca alterados. */
    this.source = null;
    this.zoom = 1;
    this.fitted = true;
  }

  render() {
    this.innerHTML = `
      <div class="iara-stage" id="iara-stage">
        <div class="iara-canvas-wrap" id="iara-canvas-wrap">
          <canvas id="iara-canvas" hidden></canvas>

          <div class="iara-stage-empty" id="iara-stage-empty">
            <iara-mark size="64"></iara-mark>
            <p>Nada no palco ainda</p>
            <span>Descreva uma imagem no painel e gere, ou abra um arquivo.</span>
          </div>

          <div class="iara-stage-busy" id="iara-stage-busy" hidden>
            <span class="iara-ripple"><i></i><i></i><i></i></span>
            <p id="iara-busy-label">Gerando…</p>
            <span id="iara-busy-detail"></span>
            <button type="button" class="iara-pill-btn" id="iara-cancel">Cancelar</button>
          </div>
        </div>

        <div class="iara-stage-bar">
          <span class="iara-stage-info" id="iara-stage-info">—</span>
          <div class="iara-zoom">
            <button type="button" class="iara-icon-btn is-sm" id="iara-zoom-out" title="Reduzir">
              <paje-symbol name="zoom-out" size="14"></paje-symbol>
            </button>
            <button type="button" class="iara-zoom-label" id="iara-zoom-label" title="Ajustar à janela">100%</button>
            <button type="button" class="iara-icon-btn is-sm" id="iara-zoom-in" title="Ampliar">
              <paje-symbol name="zoom-in" size="14"></paje-symbol>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  get canvas() {
    return this.querySelector('#iara-canvas');
  }

  /* ------------------------------ conteúdo ------------------------------ */

  /** Carrega os pixels a partir de um endereço (a ponte do ComfyUI, por exemplo). */
  async loadUrl(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Não foi possível abrir a imagem (${response.status}).`);
    await this.loadBlob(await response.blob());
  }

  async loadBlob(blob) {
    this.source?.close?.();
    this.source = await createImageBitmap(blob);

    const canvas = this.canvas;
    canvas.width = this.source.width;
    canvas.height = this.source.height;
    canvas.hidden = false;
    this.querySelector('#iara-stage-empty').hidden = true;

    this.fit();
    this.draw();
    globalEventBus.emit('iara:stage-changed', { width: this.source.width, height: this.source.height });
  }

  /** Redesenha aplicando os ajustes correntes. */
  draw() {
    if (!this.source) return;

    const canvas = this.canvas;
    const context = canvas.getContext('2d');
    const { brightness, contrast, saturation, hue, blur, sepia, invert } = iaraState.get('adjustments');

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.filter = [
      `brightness(${brightness}%)`,
      `contrast(${contrast}%)`,
      `saturate(${saturation}%)`,
      `hue-rotate(${hue}deg)`,
      `blur(${blur}px)`,
      `sepia(${sepia}%)`,
      `invert(${invert}%)`
    ].join(' ');

    context.drawImage(this.source, 0, 0);
    context.filter = 'none';
  }

  /* -------------------------------- zoom -------------------------------- */

  fit() {
    if (!this.source) return;

    const wrap = this.querySelector('#iara-canvas-wrap');
    const margin = 48;
    const scale = Math.min(
      (wrap.clientWidth - margin) / this.source.width,
      (wrap.clientHeight - margin) / this.source.height,
      1
    );

    this.zoom = Math.max(0.05, scale);
    this.fitted = true;
    this.applyZoom();
  }

  setZoom(zoom) {
    this.zoom = Math.max(0.05, Math.min(8, zoom));
    this.fitted = false;
    this.applyZoom();
  }

  applyZoom() {
    const canvas = this.canvas;
    if (!canvas || !this.source) return;

    canvas.style.width = `${this.source.width * this.zoom}px`;
    canvas.style.height = `${this.source.height * this.zoom}px`;

    this.querySelector('#iara-zoom-label').textContent = `${Math.round(this.zoom * 100)}%`;
    this.querySelector('#iara-stage-info').textContent =
      `${this.source.width} × ${this.source.height} px`;
  }

  /* ------------------------------ exportação ------------------------------ */

  /** O que sai é o canvas como está — ajustes já embutidos. */
  async exportBlob(type = 'image/png', quality = 0.92) {
    if (!this.source) return null;
    return new Promise(resolve => this.canvas.toBlob(resolve, type, quality));
  }

  /* -------------------------------- estado -------------------------------- */

  setBusy(busy, { label = 'Gerando…', detail = '' } = {}) {
    const box = this.querySelector('#iara-stage-busy');
    if (!box) return;

    box.hidden = !busy;
    if (busy) {
      this.querySelector('#iara-busy-label').textContent = label;
      this.querySelector('#iara-busy-detail').textContent = detail;
    }
  }

  setBusyDetail(detail) {
    const element = this.querySelector('#iara-busy-detail');
    if (element) element.textContent = detail;
  }

  setupEvents() {
    this.listen(this.querySelector('#iara-zoom-in'), 'click', () => this.setZoom(this.zoom * 1.25));
    this.listen(this.querySelector('#iara-zoom-out'), 'click', () => this.setZoom(this.zoom / 1.25));
    this.listen(this.querySelector('#iara-zoom-label'), 'click', () => this.fit());
    this.listen(this.querySelector('#iara-cancel'), 'click', () => globalEventBus.emit('iara:cancel'));

    // Ctrl+roda amplia, como em qualquer editor.
    this.listen(this.querySelector('#iara-canvas-wrap'), 'wheel', (event) => {
      if (!event.ctrlKey || !this.source) return;
      event.preventDefault();
      this.setZoom(this.zoom * (event.deltaY < 0 ? 1.12 : 1 / 1.12));
    }, { passive: false });

    this.listen(window, 'resize', () => {
      if (this.fitted) this.fit();
    });

    iaraState.subscribe('adjustments', () => this.draw());

    globalEventBus.on('iara:load-url', async ({ url }) => {
      try {
        await this.loadUrl(url);
      } catch (error) {
        globalEventBus.emit('iara:error', { message: error.message });
      }
    });

    globalEventBus.on('iara:load-blob', async ({ blob }) => {
      await this.loadBlob(blob);
    });
  }
}

if (!customElements.get('iara-stage')) {
  customElements.define('iara-stage', IaraStage);
}
