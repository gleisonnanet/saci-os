/**
 * Jurupari — <jurupari-statusbar>
 * Onde o backend está, e quando foi a última leitura de verdade.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';

export class JurupariStatusbar extends PajeElement {
  render() {
    this.innerHTML = `
      <footer class="jur-statusbar">
        <span class="jur-status-dot" data-dot></span>
        <span data-backend>procurando o backend…</span>
        <span class="jur-status-spacer"></span>
        <span class="jur-live-chip" data-live data-on="false">
          <i></i> <span data-live-text>sem canal ao vivo</span>
        </span>
        <span data-read>—</span>
      </footer>
    `;
  }

  setupEvents() {
    globalEventBus.on('jurupari:backend', ({ base, online }) => {
      this.querySelector('[data-dot]').dataset.on = String(Boolean(online));
      this.querySelector('[data-backend]').textContent = online
        ? `backend em ${base || 'mesma origem'}`
        : 'sem backend — os controles ficam sem dados';
    });

    globalEventBus.on('paje:ao-vivo', ({ state, upstream }) => {
      const chip = this.querySelector('[data-live]');
      chip.dataset.on = String(state === 'ligado');

      const ligados = Object.entries(upstream || {})
        .filter(([, estado]) => estado === 'ligado')
        .map(([nome]) => nome);

      this.querySelector('[data-live-text]').textContent = state === 'ligado'
        ? (ligados.length ? `ao vivo · ${ligados.join(', ')}` : 'ao vivo')
        : 'sem canal ao vivo';
    });

    globalEventBus.on('jurupari:lido', ({ section }) => {
      const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      this.querySelector('[data-read]').textContent = `${section} · lido às ${hora}`;
    });
  }
}

if (!customElements.get('jurupari-statusbar')) {
  customElements.define('jurupari-statusbar', JurupariStatusbar);
}
