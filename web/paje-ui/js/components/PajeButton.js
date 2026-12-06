/**
 * Pajé UI — <paje-button> Web Component
 * Botão customizável com variantes (primary, secondary, ghost, danger) e suporte a estados.
 */

import { PajeElement } from '../core/PajeElement.js';

export class PajeButton extends PajeElement {
  static get observedAttributes() {
    return ['variant', 'size', 'disabled'];
  }

  attributeChangedCallback() {
    this.render();
  }

  render() {
    const variant = this.getAttribute('variant') || 'primary';
    const size = this.getAttribute('size') || 'md';
    const isDisabled = this.hasAttribute('disabled');

    const classNames = ['paje-btn', `paje-btn-${variant}`];
    if (size === 'sm') classNames.push('paje-btn-sm');
    if (size === 'lg') classNames.push('paje-btn-lg');
    if (isDisabled) classNames.push('is-disabled');

    this.className = classNames.join(' ');
    this.setAttribute('role', 'button');
    this.setAttribute('tabindex', isDisabled ? '-1' : '0');
  }

  setupEvents() {
    this.listen(this, 'click', (e) => {
      if (this.hasAttribute('disabled')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      this.dispatchCustomEvent('paje-click');
    });

    this.listen(this, 'keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && !this.hasAttribute('disabled')) {
        e.preventDefault();
        this.click();
      }
    });
  }
}

if (!customElements.get('paje-button')) {
  customElements.define('paje-button', PajeButton);
}
