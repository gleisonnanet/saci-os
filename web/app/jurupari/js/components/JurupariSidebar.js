/**
 * Jurupari — <jurupari-sidebar>
 * As seções do painel, e qual delas está em cena.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';

export const SECTIONS = [
  { id: 'visao', label: 'Visão geral', icon: 'view-grid', hint: 'a casa inteira numa tela' },
  { id: 'audio', label: 'Áudio', icon: 'volume', hint: 'saídas, entradas e volume' },
  { id: 'tela', label: 'Tela e câmeras', icon: 'desktop', hint: 'resolução, taxa e dispositivos' },
  { id: 'rede', label: 'Rede', icon: 'devices', hint: 'placas, endereços e wi-fi' },
  { id: 'ia', label: 'Inteligência artificial', icon: 'package', hint: 'serviços e papéis' }
];

export class JurupariSidebar extends PajeElement {
  render() {
    this.innerHTML = `
      <nav class="jur-sidebar">
        ${SECTIONS.map(secao => `
          <button type="button" class="jur-section" data-go="${secao.id}">
            <paje-symbol name="${secao.icon}" size="16"></paje-symbol>
            <span class="jur-section-text">
              <strong>${secao.label}</strong>
              <span>${secao.hint}</span>
            </span>
          </button>
        `).join('')}

        <footer class="jur-sidebar-foot">
          <span>Saci OS</span>
          <span data-backend>procurando o backend…</span>
        </footer>
      </nav>
    `;
  }

  select(id) {
    const secao = SECTIONS.find(item => item.id === id) || SECTIONS[0];

    this.querySelectorAll('[data-go]').forEach(botao => {
      botao.classList.toggle('is-active', botao.dataset.go === secao.id);
    });

    globalEventBus.emit('jurupari:secao', secao);
  }

  setupEvents() {
    this.querySelectorAll('[data-go]').forEach(botao => {
      this.listen(botao, 'click', () => this.select(botao.dataset.go));
    });

    globalEventBus.on('jurupari:backend', ({ base }) => {
      const node = this.querySelector('[data-backend]');
      if (node) node.textContent = base || 'mesma origem';
    });

    this.select(SECTIONS[0].id);
  }
}

if (!customElements.get('jurupari-sidebar')) {
  customElements.define('jurupari-sidebar', JurupariSidebar);
}
