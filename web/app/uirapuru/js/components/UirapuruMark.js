/**
 * Uirapuru — <uirapuru-mark>
 *
 * A marca do player. Enquanto não existe o PNG gerado no ComfyUI, o próprio
 * componente desenha o símbolo em SVG, seguindo a linguagem dos outros apps:
 * a criatura em círculo ao redor do controle de transporte, geometria tribal,
 * laranja e dourado sobre preto.
 *
 * Assim que `image/logo/logo.png` existir, ele assume automaticamente.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';

const LOGO_PATH = './image/logo/logo.png';

export class UirapuruMark extends PajeElement {
  static get observedAttributes() {
    return ['size'];
  }

  attributeChangedCallback() {
    if (this.isConnected) this.render();
  }

  render() {
    const size = parseInt(this.getAttribute('size') || '32', 10);

    this.style.display = 'inline-flex';
    this.style.width = `${size}px`;
    this.style.height = `${size}px`;
    this.style.flex = '0 0 auto';

    this.innerHTML = `<img src="${LOGO_PATH}" alt="Uirapuru" width="${size}" height="${size}"
                           style="width:100%;height:100%;object-fit:contain;" />`;

    // Sem o logo gerado, cai no símbolo vetorial.
    const img = this.firstElementChild;
    img.addEventListener('error', () => { this.innerHTML = UirapuruMark.svg(size); }, { once: true });
  }

  /** Símbolo vetorial: asas em ondas sonoras, corpo geométrico e play central. */
  static svg(size = 32) {
    const id = `uira-${Math.random().toString(36).slice(2, 8)}`;

    return `
      <svg viewBox="0 0 100 100" width="${size}" height="${size}" fill="none" aria-label="Uirapuru" role="img">
        <defs>
          <linearGradient id="${id}" x1="14" y1="10" x2="86" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#F3B53F"/>
            <stop offset="0.5" stop-color="#E67E22"/>
            <stop offset="1" stop-color="#B85C1E"/>
          </linearGradient>
        </defs>

        <g stroke="url(#${id})" stroke-linecap="round">
          <!-- asas abertas como ondas sonoras concêntricas -->
          <path d="M27 26 A32 32 0 0 0 27 74" stroke-width="5"/>
          <path d="M17 18 A44 44 0 0 0 17 82" stroke-width="3.4" opacity="0.62"/>
          <path d="M8 11 A56 56 0 0 0 8 89" stroke-width="2.4" opacity="0.3"/>
          <path d="M73 26 A32 32 0 0 1 73 74" stroke-width="5"/>
          <path d="M83 18 A44 44 0 0 1 83 82" stroke-width="3.4" opacity="0.62"/>
          <path d="M92 11 A56 56 0 0 1 92 89" stroke-width="2.4" opacity="0.3"/>
        </g>

        <!-- crista e cauda: o pássaro sugerido pela geometria -->
        <path d="M50 6 L58 21 L50 17 L42 21 Z" fill="url(#${id})"/>
        <path d="M43 79 L50 95 L57 79 L50 83 Z" fill="url(#${id})"/>

        <!-- o som: círculo central com entalhes tribais -->
        <circle cx="50" cy="50" r="23" stroke="url(#${id})" stroke-width="3.4"/>
        <path d="M50 23.5v-5M50 81.5v-5M23.5 50h-5M81.5 50h5"
              stroke="url(#${id})" stroke-width="3" stroke-linecap="round"/>

        <!-- play incorporado -->
        <path d="M44 40.5 L62.5 50 L44 59.5 Z" fill="url(#${id})"/>
      </svg>
    `;
  }
}

if (!customElements.get('uirapuru-mark')) {
  customElements.define('uirapuru-mark', UirapuruMark);
}
