/**
 * Pajé UI — <paje-window> Web Component
 * Janela desktop interativa com drag-and-drop, ordenação por z-index e botões de controle.
 */

import { PajeElement } from '../core/PajeElement.js';
import { globalWindowManager } from '../core/WindowManager.js';

export class PajeWindow extends PajeElement {
  static get observedAttributes() {
    return ['title', 'icon', 'width', 'height', 'top', 'left'];
  }

  attributeChangedCallback() {
    this.render();
  }

  connectedCallback() {
    super.connectedCallback();
    globalWindowManager.register(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    globalWindowManager.unregister(this);
  }

  render() {
    const title = this.getAttribute('title') || 'Janela do Pajé';
    const iconName = this.getAttribute('icon') || 'files';
    const width = this.getAttribute('width') || '480px';
    const height = this.getAttribute('height') || '320px';
    const top = this.getAttribute('top') || '100px';
    const left = this.getAttribute('left') || '100px';

    this.classList.add('paje-window-container');
    this.style.width = width;
    this.style.height = height;
    this.style.top = top;
    this.style.left = left;

    // Preserva o conteúdo inserido pelo usuário
    const bodyContent = this.getAttribute('data-content') || this.innerHTML || '';

    this.innerHTML = `
      <div class="paje-window-titlebar" data-role="titlebar">
        <div class="paje-window-title">
          <paje-icon name="${iconName}" size="18"></paje-icon>
          <span>${title}</span>
        </div>
        <div class="paje-window-controls">
          <button type="button" class="paje-window-btn paje-window-btn-minimize" data-action="minimize" title="Minimizar">—</button>
          <button type="button" class="paje-window-btn paje-window-btn-maximize" data-action="maximize" title="Maximizar">□</button>
          <button type="button" class="paje-window-btn paje-window-btn-close" data-action="close" title="Fechar">✕</button>
        </div>
      </div>
      <div class="paje-window-body">
        ${bodyContent}
      </div>
    `;
  }

  setupEvents() {
    // Foco ao clicar na janela
    this.listen(this, 'mousedown', () => {
      globalWindowManager.focus(this);
    });

    // Botões da barra de título (sem usar onclick)
    const btnClose = this.querySelector('[data-action="close"]');
    if (btnClose) {
      this.listen(btnClose, 'click', (e) => {
        e.stopPropagation();
        this.close();
      });
    }

    const btnMinimize = this.querySelector('[data-action="minimize"]');
    if (btnMinimize) {
      this.listen(btnMinimize, 'click', (e) => {
        e.stopPropagation();
        this.toggleMinimize();
      });
    }

    const btnMaximize = this.querySelector('[data-action="maximize"]');
    if (btnMaximize) {
      this.listen(btnMaximize, 'click', (e) => {
        e.stopPropagation();
        this.toggleMaximize();
      });
    }

    // Funcionalidade de arrastar (Drag and drop)
    const titlebar = this.querySelector('[data-role="titlebar"]');
    if (titlebar) {
      let isDragging = false;
      let startX = 0, startY = 0;
      let initialLeft = 0, initialTop = 0;

      this.listen(titlebar, 'mousedown', (e) => {
        if (e.target.closest('.paje-window-controls')) return;
        isDragging = true;
        startX = e.clientX;
        startY = e.clientY;
        initialLeft = this.offsetLeft;
        initialTop = this.offsetTop;
        document.body.style.userSelect = 'none';
      });

      this.listen(window, 'mousemove', (e) => {
        if (!isDragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        this.style.left = `${initialLeft + dx}px`;
        this.style.top = `${initialTop + dy}px`;
      });

      this.listen(window, 'mouseup', () => {
        if (isDragging) {
          isDragging = false;
          document.body.style.userSelect = '';
        }
      });
    }
  }

  close() {
    this.dispatchCustomEvent('paje-window-close');
    this.remove();
  }

  toggleMinimize() {
    const isMinimized = this.classList.toggle('is-minimized');
    if (isMinimized) {
      this.style.height = '40px';
    } else {
      this.style.height = this.getAttribute('height') || '320px';
    }
    this.dispatchCustomEvent('paje-window-minimize', { isMinimized });
  }

  toggleMaximize() {
    const isMaximized = this.classList.toggle('is-maximized');
    if (isMaximized) {
      this._savedPosition = {
        top: this.style.top,
        left: this.style.left,
        width: this.style.width,
        height: this.style.height
      };
      this.style.top = '0px';
      this.style.left = '0px';
      this.style.width = '100vw';
      this.style.height = '100vh';
    } else if (this._savedPosition) {
      this.style.top = this._savedPosition.top;
      this.style.left = this._savedPosition.left;
      this.style.width = this._savedPosition.width;
      this.style.height = this._savedPosition.height;
    }
    this.dispatchCustomEvent('paje-window-maximize', { isMaximized });
  }
}

if (!customElements.get('paje-window')) {
  customElements.define('paje-window', PajeWindow);
}
