/**
 * Curupira — <curupira-mark>
 * A marca do navegador, com símbolo vetorial de reserva.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';

const LOGO_PATH = './image/logo/logo.png';

export class CurupiraMark extends PajeElement {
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

    this.innerHTML = `<img src="${LOGO_PATH}" alt="Curupira" width="${size}" height="${size}"
                           style="width:100%;height:100%;object-fit:contain;" />`;

    this.firstElementChild.addEventListener('error', () => {
      this.innerHTML = CurupiraMark.svg(size);
    }, { once: true });
  }

  /** Globo cercado pelo anel de pegadas viradas. */
  static svg(size = 28) {
    const id = `cur-${Math.random().toString(36).slice(2, 8)}`;
    const prints = Array.from({ length: 8 }, (_, index) => {
      const angle = (index / 8) * Math.PI * 2;
      const x = 50 + Math.cos(angle) * 39;
      const y = 50 + Math.sin(angle) * 39;
      const rotation = (angle * 180) / Math.PI + 90;
      return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="3" ry="5"
                       transform="rotate(${rotation.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"
                       fill="url(#${id})" opacity="0.85"/>`;
    }).join('');

    return `
      <svg viewBox="0 0 100 100" width="${size}" height="${size}" fill="none" role="img" aria-label="Curupira">
        <defs>
          <linearGradient id="${id}" x1="14" y1="14" x2="86" y2="86" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#F3B53F"/>
            <stop offset="0.55" stop-color="#E67E22"/>
            <stop offset="1" stop-color="#B02E12"/>
          </linearGradient>
        </defs>

        ${prints}

        <circle cx="50" cy="50" r="26" stroke="url(#${id})" stroke-width="3.6"/>
        <ellipse cx="50" cy="50" rx="11" ry="26" stroke="url(#${id})" stroke-width="2.6"/>
        <path d="M24 50h52M28.5 36h43M28.5 64h43" stroke="url(#${id})" stroke-width="2.6" stroke-linecap="round"/>
      </svg>
    `;
  }
}

if (!customElements.get('curupira-mark')) {
  customElements.define('curupira-mark', CurupiraMark);
}
