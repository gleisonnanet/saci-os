/**
 * Pajé UI — <paje-card> Web Component
 * Card de conteúdo encapsulado.
 */

import { PajeElement } from '../core/PajeElement.js';

export class PajeCard extends PajeElement {
  render() {
    this.classList.add('paje-surface-elevated');
  }
}

if (!customElements.get('paje-card')) {
  customElements.define('paje-card', PajeCard);
}
