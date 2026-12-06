/**
 * Saci File Manager — <saci-dialog>
 * Diálogos modais do Saci: entrada de texto (substitui o prompt nativo) e confirmação.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { escapeHtml } from '../services/Formatters.js';

export class SaciDialog extends PajeElement {
  /**
   * Diálogo com campo de texto.
   * @param {{title?: string, label?: string, value?: string, placeholder?: string,
   *          confirmText?: string, cancelText?: string, icon?: string, selectBase?: boolean}} options
   * @returns {Promise<string|null>} Texto informado ou null se cancelado.
   */
  static prompt(options = {}) {
    return SaciDialog.mount({ ...options, mode: 'prompt' });
  }

  /**
   * Diálogo de confirmação.
   * @param {{title?: string, message?: string, confirmText?: string, cancelText?: string,
   *          icon?: string, danger?: boolean}} options
   * @returns {Promise<boolean>}
   */
  static confirm(options = {}) {
    return SaciDialog.mount({ ...options, mode: 'confirm' }).then(Boolean);
  }

  static mount(options) {
    return new Promise((resolve) => {
      document.querySelectorAll('saci-dialog').forEach(dialog => dialog.remove());

      const dialog = document.createElement('saci-dialog');
      dialog.options = options;
      dialog.resolve = (value) => {
        dialog.remove();
        resolve(value);
      };
      document.body.appendChild(dialog);
    });
  }

  constructor() {
    super();
    this.options = {};
    this.resolve = () => {};
  }

  render() {
    const {
      mode = 'confirm',
      title = 'Saci',
      message = '',
      label = '',
      value = '',
      placeholder = '',
      confirmText = 'Confirmar',
      cancelText = 'Cancelar',
      icon = 'info',
      danger = false
    } = this.options;

    this.className = 'saci-dialog-backdrop';

    const body = mode === 'prompt'
      ? `
        ${label ? `<label class="paje-label" for="saci-dialog-input">${escapeHtml(label)}</label>` : ''}
        <input type="text" id="saci-dialog-input" class="paje-input saci-dialog-input"
               value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" autocomplete="off" spellcheck="false" />
        <p class="saci-dialog-error" hidden></p>
      `
      : `<p class="saci-dialog-message">${escapeHtml(message)}</p>`;

    this.innerHTML = `
      <div class="saci-dialog" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <header class="saci-dialog-header">
          <span class="saci-dialog-icon ${danger ? 'is-danger' : ''}">
            <paje-symbol name="${icon}" size="22"></paje-symbol>
          </span>
          <h4 class="saci-dialog-title">${escapeHtml(title)}</h4>
        </header>

        <div class="saci-dialog-body">${body}</div>

        <footer class="saci-dialog-footer">
          <paje-button variant="ghost" size="sm" data-action="cancel">${escapeHtml(cancelText)}</paje-button>
          <paje-button variant="${danger ? 'danger' : 'primary'}" size="sm" data-action="confirm">${escapeHtml(confirmText)}</paje-button>
        </footer>
      </div>
    `;
  }

  setupEvents() {
    const input = this.querySelector('#saci-dialog-input');

    if (input) {
      requestAnimationFrame(() => {
        input.focus();
        // Ao renomear, selecionar apenas o nome base mantém a extensão intacta.
        const dot = input.value.lastIndexOf('.');
        if (this.options.selectBase && dot > 0) {
          input.setSelectionRange(0, dot);
        } else {
          input.select();
        }
      });

      this.listen(input, 'keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          this.submit();
        }
      });
    }

    this.listen(this.querySelector('[data-action="confirm"]'), 'click', () => this.submit());
    this.listen(this.querySelector('[data-action="cancel"]'), 'click', () => this.cancel());

    this.listen(this, 'pointerdown', (event) => {
      if (event.target === this) this.cancel();
    });

    this.listen(document, 'keydown', (event) => {
      if (event.key === 'Escape' && this.isConnected) {
        event.preventDefault();
        event.stopPropagation();
        this.cancel();
      }
    }, { capture: true });
  }

  submit() {
    if (this.options.mode !== 'prompt') {
      this.resolve(true);
      return;
    }

    const input = this.querySelector('#saci-dialog-input');
    const text = (input?.value || '').trim();

    if (!text) {
      this.showError('Informe um nome válido.');
      return;
    }
    if (/[\/\\]/.test(text)) {
      this.showError('O nome não pode conter "/" nem "\\".');
      return;
    }

    this.resolve(text);
  }

  cancel() {
    this.resolve(this.options.mode === 'prompt' ? null : false);
  }

  showError(text) {
    const error = this.querySelector('.saci-dialog-error');
    if (!error) return;
    error.textContent = text;
    error.hidden = false;
    this.querySelector('#saci-dialog-input')?.focus();
  }
}

if (!customElements.get('saci-dialog')) {
  customElements.define('saci-dialog', SaciDialog);
}
