/**
 * Saci File Manager — <saci-viewer>
 * Visualizador rápido de arquivos (Enter ou duplo clique) para imagens, texto e código.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { iconForEntry, kindOf, isTextLike, isImageLike } from '../services/FileIcons.js';
import { formatBytes, formatDate, escapeHtml } from '../services/Formatters.js';

export class SaciViewer extends PajeElement {
  /**
   * @param {object} entry Entrada retornada pelo WorkspaceFS.
   */
  static open(entry) {
    document.querySelectorAll('saci-viewer').forEach(viewer => viewer.remove());
    const viewer = document.createElement('saci-viewer');
    viewer.entry = entry;
    document.body.appendChild(viewer);
    return viewer;
  }

  constructor() {
    super();
    this.entry = null;
  }

  render() {
    const entry = this.entry;
    if (!entry) return;

    this.className = 'saci-dialog-backdrop';
    this.innerHTML = `
      <div class="saci-viewer" role="dialog" aria-modal="true" aria-label="${escapeHtml(entry.name)}">
        <header class="saci-viewer-head">
          <paje-icon name="${iconForEntry(entry)}" size="20"></paje-icon>
          <div class="saci-viewer-title">
            <strong>${escapeHtml(entry.name)}</strong>
            <span>${escapeHtml(kindOf(entry))} · ${formatBytes(entry.size)} · ${formatDate(entry.mtime)}</span>
          </div>
          <button type="button" class="saci-icon-btn" data-close title="Fechar (Esc)"><paje-symbol name="close" size="16"></paje-symbol></button>
        </header>
        <div class="saci-viewer-body">${this.bodyMarkup(entry)}</div>
      </div>
    `;
  }

  bodyMarkup(entry) {
    if (entry.src) {
      return `<img class="saci-viewer-image" src="${escapeHtml(entry.src)}" alt="${escapeHtml(entry.name)}" />`;
    }
    if (isImageLike(entry) && entry.content.trim().startsWith('<svg')) {
      return `<div class="saci-viewer-svg">${entry.content}</div>`;
    }
    if (isTextLike(entry) && entry.content) {
      return `<pre class="saci-viewer-code">${escapeHtml(entry.content)}</pre>`;
    }

    return `
      <div class="saci-viewer-fallback">
        <paje-icon name="${iconForEntry(entry)}" size="72"></paje-icon>
        <p>Nenhum aplicativo do Saci OS abre este formato ainda.</p>
        <span>${escapeHtml(entry.content || 'Conteúdo binário')}</span>
      </div>
    `;
  }

  setupEvents() {
    this.listen(this.querySelector('[data-close]'), 'click', () => this.remove());
    this.listen(this, 'pointerdown', (event) => {
      if (event.target === this) this.remove();
    });
    this.listen(document, 'keydown', (event) => {
      if (event.key === 'Escape' && this.isConnected) {
        event.preventDefault();
        event.stopPropagation();
        this.remove();
      }
    }, { capture: true });
  }
}

if (!customElements.get('saci-viewer')) {
  customElements.define('saci-viewer', SaciViewer);
}
