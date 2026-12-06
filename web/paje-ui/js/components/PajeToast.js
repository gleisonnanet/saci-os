/**
 * Pajé UI — <paje-toast> Web Component & Notification Service
 * Sistema de mensagens do sistema e notificações flutuantes.
 */

import { PajeElement } from '../core/PajeElement.js';

export class PajeToast extends PajeElement {
  static show(options = {}) {
    let container = document.querySelector('.paje-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'paje-toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('paje-toast');
    if (options.type) toast.setAttribute('type', options.type);
    if (options.title) toast.setAttribute('title', options.title);
    if (options.message) toast.setAttribute('message', options.message);
    if (options.duration) toast.setAttribute('duration', String(options.duration));

    container.appendChild(toast);
    return toast;
  }

  render() {
    const type = this.getAttribute('type') || 'info';
    const title = this.getAttribute('title') || 'Notificação';
    const message = this.getAttribute('message') || '';
    const duration = parseInt(this.getAttribute('duration') || '4000', 10);

    const iconsMap = {
      success: '✓',
      error: '✕',
      warning: '⚠',
      info: 'ℹ'
    };

    this.className = `paje-toast paje-toast-${type}`;
    this.innerHTML = `
      <div style="font-size: 18px;">${iconsMap[type] || 'ℹ'}</div>
      <div class="paje-toast-content">
        <div class="paje-toast-title">${title}</div>
        ${message ? `<div class="paje-toast-message">${message}</div>` : ''}
      </div>
    `;

    if (duration > 0) {
      setTimeout(() => this.remove(), duration);
    }
  }
}

if (!customElements.get('paje-toast')) {
  customElements.define('paje-toast', PajeToast);
}
