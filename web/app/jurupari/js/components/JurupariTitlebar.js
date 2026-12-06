/**
 * Jurupari — <jurupari-titlebar>
 *
 * Marca, nome da seção e controles de janela. Os controles seguem a convenção
 * da casa (`jur-window-controls`): é por ela que a concha do Saci OS os
 * esconde quando o app roda dentro de uma janela do sistema, em vez de
 * empilhar duas molduras.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import './JurupariMark.js';

export class JurupariTitlebar extends PajeElement {
  render() {
    this.innerHTML = `
      <div class="jur-titlebar">
        <div class="jur-brand">
          <jurupari-mark size="26"></jurupari-mark>
          <span class="jur-brand-text">
            <strong>Jurupari</strong>
            <span>painel de controle</span>
          </span>
        </div>

        <div class="jur-titlebar-section">
          <paje-symbol name="chevron-right" size="13"></paje-symbol>
          <span data-section>Visão geral</span>
        </div>

        <div class="jur-titlebar-actions">
          <button type="button" class="jur-icon-btn" data-theme title="Alternar tema">
            <paje-symbol name="theme" size="15"></paje-symbol>
          </button>

          <div class="jur-window-controls">
            <button type="button" class="jur-win-btn is-min" data-window="minimize" title="Minimizar"></button>
            <button type="button" class="jur-win-btn is-max" data-window="maximize" title="Maximizar"></button>
            <button type="button" class="jur-win-btn is-close" data-window="close" title="Fechar"></button>
          </div>
        </div>
      </div>
    `;
  }

  setupEvents() {
    globalEventBus.on('jurupari:secao', ({ label }) => {
      const node = this.querySelector('[data-section]');
      if (node) node.textContent = label;
    });

    this.listen(this.querySelector('[data-theme]'), 'click', () => {
      const raiz = document.documentElement;
      raiz.dataset.theme = raiz.dataset.theme === 'light' ? 'dark' : 'light';
    });

    // Fora da concha, os botões de janela fazem o que dá para fazer sozinho.
    this.listen(this.querySelector('[data-window="close"]'), 'click', () => window.close());
  }
}

if (!customElements.get('jurupari-titlebar')) {
  customElements.define('jurupari-titlebar', JurupariTitlebar);
}
