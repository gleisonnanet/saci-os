/**
 * Pajé UI — <paje-dialog> Web Component
 * Modal de diálogo e confirmação para ações de sistema.
 */

import { PajeElement } from '../core/PajeElement.js';

export class PajeDialog extends PajeElement {
  static confirm(options = {}) {
    return new Promise((resolve) => {
      const dialog = document.createElement('paje-dialog');
      dialog.setAttribute('title', options.title || 'Confirmação');
      dialog.setAttribute('message', options.message || 'Deseja continuar?');
      if (options.confirmText) dialog.setAttribute('confirm-text', options.confirmText);
      if (options.cancelText) dialog.setAttribute('cancel-text', options.cancelText);

      document.body.appendChild(dialog);

      dialog.addEventListener('paje-dialog-confirm', () => {
        dialog.remove();
        resolve(true);
      });

      dialog.addEventListener('paje-dialog-cancel', () => {
        dialog.remove();
        resolve(false);
      });
    });
  }

  render() {
    const title = this.getAttribute('title') || 'Atenção';
    const message = this.getAttribute('message') || '';
    const confirmText = this.getAttribute('confirm-text') || 'Confirmar';
    const cancelText = this.getAttribute('cancel-text') || 'Cancelar';

    this.style.position = 'fixed';
    this.style.top = '0';
    this.style.left = '0';
    this.style.width = '100vw';
    this.style.height = '100vh';
    this.style.backgroundColor = 'rgba(0, 0, 0, 0.65)';
    this.style.backdropFilter = 'blur(4px)';
    this.style.display = 'flex';
    this.style.alignItems = 'center';
    this.style.justifyContent = 'center';
    this.style.zIndex = '1000';

    this.innerHTML = `
      <div class="paje-surface-elevated" style="width: 100%; max-width: 420px; border-radius: var(--paje-radius-lg); overflow: hidden; box-shadow: var(--paje-shadow-lg);">
        <div class="paje-card-header">
          <span>${title}</span>
        </div>
        <div class="paje-card-body">
          <p>${message}</p>
        </div>
        <div class="paje-card-footer">
          <paje-button variant="ghost" data-action="cancel">${cancelText}</paje-button>
          <paje-button variant="primary" data-action="confirm">${confirmText}</paje-button>
        </div>
      </div>
    `;
  }

  setupEvents() {
    const btnConfirm = this.querySelector('[data-action="confirm"]');
    if (btnConfirm) {
      this.listen(btnConfirm, 'click', () => {
        this.dispatchCustomEvent('paje-dialog-confirm');
      });
    }

    const btnCancel = this.querySelector('[data-action="cancel"]');
    if (btnCancel) {
      this.listen(btnCancel, 'click', () => {
        this.dispatchCustomEvent('paje-dialog-cancel');
      });
    }
  }
}

if (!customElements.get('paje-dialog')) {
  customElements.define('paje-dialog', PajeDialog);
}
