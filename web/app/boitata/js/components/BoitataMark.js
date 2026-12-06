/**
 * Boitatá — <boitata-mark>
 * A marca do player, com um símbolo vetorial de reserva caso o PNG falte.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';

const LOGO_PATH = './image/logo/logo.png';

export class BoitataMark extends PajeElement {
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

    this.innerHTML = `<img src="${LOGO_PATH}" alt="Boitatá" width="${size}" height="${size}"
                           style="width:100%;height:100%;object-fit:contain;" />`;

    this.firstElementChild.addEventListener('error', () => {
      this.innerHTML = BoitataMark.svg(size);
    }, { once: true });
  }

  /** Serpente de fogo em anel ao redor do play — a linguagem dos players. */
  static svg(size = 32) {
    const id = `boi-${Math.random().toString(36).slice(2, 8)}`;

    return `
      <svg viewBox="0 0 100 100" width="${size}" height="${size}" fill="none" role="img" aria-label="Boitatá">
        <defs>
          <linearGradient id="${id}" x1="12" y1="12" x2="88" y2="88" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#F3B53F"/>
            <stop offset="0.55" stop-color="#E67E22"/>
            <stop offset="1" stop-color="#B02E12"/>
          </linearGradient>
        </defs>

        <g stroke="url(#${id})" stroke-linecap="round">
          <path d="M50 8 A42 42 0 1 1 22 20" stroke-width="7"/>
          <path d="M50 18 A32 32 0 1 0 78 34" stroke-width="4" opacity="0.55"/>
        </g>
        <path d="M20 16 L32 22 L22 30 Z" fill="url(#${id})"/>

        <circle cx="50" cy="50" r="22" stroke="url(#${id})" stroke-width="3.4"/>
        <path d="M44 40 L63 50 L44 60 Z" fill="url(#${id})"/>
      </svg>
    `;
  }
}

if (!customElements.get('boitata-mark')) {
  customElements.define('boitata-mark', BoitataMark);
}
