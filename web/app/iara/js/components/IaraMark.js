/**
 * Iara — <iara-mark>
 * A marca do estúdio, com símbolo vetorial de reserva.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';

const LOGO_PATH = './image/logo/logo.png';

export class IaraMark extends PajeElement {
  static get observedAttributes() {
    return ['size'];
  }

  attributeChangedCallback() {
    if (this.isConnected) this.render();
  }

  render() {
    const size = parseInt(this.getAttribute('size') || '28', 10);

    this.style.display = 'inline-flex';
    this.style.width = `${size}px`;
    this.style.height = `${size}px`;
    this.style.flex = '0 0 auto';

    this.innerHTML = `<img src="${LOGO_PATH}" alt="Iara" width="${size}" height="${size}"
                           style="width:100%;height:100%;object-fit:contain;" />`;

    this.firstElementChild.addEventListener('error', () => {
      this.innerHTML = IaraMark.svg(size);
    }, { once: true });
  }

  /** Moldura de imagem dentro do anel de ondas da água. */
  static svg(size = 28) {
    const id = `iara-${Math.random().toString(36).slice(2, 8)}`;
    const ripples = [30, 36, 42].map((radius, index) =>
      `<circle cx="50" cy="50" r="${radius}" stroke="url(#${id})" stroke-width="${2.6 - index * 0.5}"
               opacity="${0.8 - index * 0.22}"/>`).join('');

    return `
      <svg viewBox="0 0 100 100" width="${size}" height="${size}" fill="none" role="img" aria-label="Iara">
        <defs>
          <linearGradient id="${id}" x1="14" y1="14" x2="86" y2="86" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#F3B53F"/>
            <stop offset="0.55" stop-color="#E67E22"/>
            <stop offset="1" stop-color="#B85C1E"/>
          </linearGradient>
        </defs>

        ${ripples}

        <rect x="31" y="33" width="38" height="34" rx="3" stroke="url(#${id})" stroke-width="3.4"/>
        <circle cx="43" cy="45" r="4.4" fill="url(#${id})"/>
        <path d="M34 63 L45 52 L52 59 L58 54 L66 63 Z" fill="url(#${id})"/>
      </svg>
    `;
  }
}

if (!customElements.get('iara-mark')) {
  customElements.define('iara-mark', IaraMark);
}
