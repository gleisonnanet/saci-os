/**
 * Jurupari — base das seções
 *
 * Toda seção do painel faz a mesma dança: aparece, lê a máquina, mostra o que
 * leu, repete de tempos em tempos e some quando outra entra. Escrever isso
 * cinco vezes seria cinco chances de escrever diferente.
 *
 * A releitura só acontece na seção visível. Um painel de controle que consulta
 * o sistema inteiro o tempo todo vira parte do problema que ele mede.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';

export class JurupariPane extends PajeElement {
  constructor() {
    super();
    this.active = false;
    this.timer = null;
    /** De quanto em quanto tempo reler, enquanto visível. 0 desliga. */
    this.interval = 0;
  }

  /** O quadro comum: título, explicação, botão de reler e o corpo da seção. */
  frame(title, hint, body = '') {
    return `
      <header class="jur-pane-head">
        <div>
          <h2>${title}</h2>
          <p>${hint}</p>
        </div>
        <button type="button" class="jur-btn" data-refresh>
          <paje-symbol name="refresh" size="13"></paje-symbol> reler
        </button>
      </header>
      <p class="jur-pane-error" data-error hidden></p>
      <div class="jur-pane-body" data-body>${body}</div>
    `;
  }

  fail(error) {
    const node = this.querySelector('[data-error]');
    if (!node) return;
    node.hidden = !error;
    node.textContent = error ? String(error.message || error) : '';
  }

  /** Chamado pela concha quando a seção entra em cena. */
  activate() {
    if (this.active) return;
    this.active = true;
    this.hidden = false;
    this.refresh();

    if (this.interval > 0) {
      this.timer = setInterval(() => this.refresh(), this.interval);
    }
  }

  deactivate() {
    this.active = false;
    this.hidden = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async refresh() {
    try {
      await this.load();
      this.fail(null);
      globalEventBus.emit('jurupari:lido', { section: this.dataset.section });
    } catch (error) {
      this.fail(error);
    }
  }

  /** Cada seção implementa o seu. */
  async load() {}

  setupEvents() {
    this.hidden = true;
    this.listen(this.querySelector('[data-refresh]'), 'click', () => this.refresh());
    this.bind?.();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.timer) clearInterval(this.timer);
  }
}
