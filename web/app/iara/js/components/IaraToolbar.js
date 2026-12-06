/**
 * Iara — <iara-toolbar>
 * Identidade, estado dos serviços, ações de arquivo e controles de janela.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { iaraState } from '../services/IaraState.js';
import { comfy } from '../services/ComfyClient.js';
import './IaraMark.js';

export class IaraToolbar extends PajeElement {
  render() {
    this.innerHTML = `
      <div class="iara-toolbar">
        <div class="iara-brand">
          <iara-mark size="28"></iara-mark>
          <div class="iara-brand-text">
            <strong>Iara</strong>
            <span>Estúdio de Imagem</span>
          </div>
        </div>

        <div class="iara-toolbar-actions">
          <button type="button" class="iara-pill-btn" id="iara-open">
            <paje-symbol name="folder" size="14"></paje-symbol><span>Abrir</span>
          </button>
          <button type="button" class="iara-pill-btn" id="iara-export-top">
            <paje-symbol name="download" size="14"></paje-symbol><span>Exportar</span>
          </button>
          <input type="file" id="iara-file" accept="image/*" hidden />
        </div>

        <div class="iara-status" id="iara-status" title="Serviços externos">
          <span class="iara-status-dot" id="iara-status-dot"></span>
          <span id="iara-status-text">verificando…</span>
        </div>

        <div class="iara-toolbar-right">
          <button type="button" class="iara-icon-btn" id="iara-gallery-toggle" title="Galeria de gerações">
            <paje-symbol name="view-grid" size="15"></paje-symbol>
          </button>
          <button type="button" class="iara-icon-btn" id="iara-theme" title="Alternar tema">
            <paje-symbol name="theme" size="15"></paje-symbol>
          </button>
          <div class="iara-window-controls">
            <button type="button" class="iara-win-btn is-min" data-window="minimize" title="Minimizar"></button>
            <button type="button" class="iara-win-btn is-max" data-window="maximize" title="Maximizar"></button>
            <button type="button" class="iara-win-btn is-close" data-window="close" title="Fechar"></button>
          </div>
        </div>
      </div>
    `;
  }

  /** O selo de serviços é o primeiro lugar onde um problema aparece. */
  async refreshHealth() {
    const dot = this.querySelector('#iara-status-dot');
    const text = this.querySelector('#iara-status-text');
    if (!dot || !text) return;

    const health = await comfy.health();
    const comfyui = health.services?.comfyui;

    if (!health.ok) {
      dot.className = 'iara-status-dot is-off';
      text.textContent = 'backend fora do ar';
      this.querySelector('#iara-status').title =
        'Inicie o backend: uvicorn backend.main:app --port 8000';
      return;
    }

    if (!comfyui?.online) {
      dot.className = 'iara-status-dot is-warn';
      text.textContent = 'ComfyUI indisponível';
      this.querySelector('#iara-status').title = `Sem resposta em ${comfyui?.host || '—'}`;
      return;
    }

    dot.className = 'iara-status-dot is-on';
    text.textContent = 'ComfyUI pronto';
    this.querySelector('#iara-status').title = comfyui.host;
  }

  setupEvents() {
    const file = this.querySelector('#iara-file');

    this.listen(this.querySelector('#iara-open'), 'click', () => file.click());
    this.listen(file, 'change', () => {
      const chosen = file.files?.[0];
      if (chosen) globalEventBus.emit('iara:load-blob', { blob: chosen });
      file.value = '';
    });

    this.listen(this.querySelector('#iara-export-top'), 'click', () => globalEventBus.emit('iara:export'));
    this.listen(this.querySelector('#iara-gallery-toggle'), 'click', () => iaraState.toggle('galleryOpen'));
    this.listen(this.querySelector('#iara-theme'), 'click', () => {
      iaraState.set('theme', iaraState.get('theme') === 'dark' ? 'light' : 'dark');
    });

    this.querySelectorAll('[data-window]').forEach(button => {
      this.listen(button, 'click', () => globalEventBus.emit('iara:window', button.dataset.window));
    });

    iaraState.subscribe('galleryOpen', ({ value }) => {
      this.querySelector('#iara-gallery-toggle')?.classList.toggle('is-active', value);
    });
    this.querySelector('#iara-gallery-toggle')?.classList.toggle('is-active', iaraState.get('galleryOpen'));

    globalEventBus.on('iara:health', () => this.refreshHealth());
    this.refreshHealth();
  }
}

if (!customElements.get('iara-toolbar')) {
  customElements.define('iara-toolbar', IaraToolbar);
}
