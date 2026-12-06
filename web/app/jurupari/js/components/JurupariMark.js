/**
 * Jurupari — <jurupari-mark>
 *
 * A marca do painel. Jurupari é o legislador: aquele que traz as regras da
 * casa. O símbolo junta as duas coisas que o app faz — a máscara ritual, em
 * geometria tribal, dentro de um anel de marcações como o de um controle.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';

export class JurupariMark extends PajeElement {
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

    // O anel de marcações: doze traços, como um mostrador.
    const ticks = Array.from({ length: 12 }, (_, index) => {
      const angle = (index * 30 * Math.PI) / 180;
      const interno = index % 3 === 0 ? 17 : 19;
      return `<line x1="${(24 + Math.sin(angle) * interno).toFixed(1)}"
                    y1="${(24 - Math.cos(angle) * interno).toFixed(1)}"
                    x2="${(24 + Math.sin(angle) * 21.5).toFixed(1)}"
                    y2="${(24 - Math.cos(angle) * 21.5).toFixed(1)}"
                    stroke-width="${index % 3 === 0 ? 2 : 1.2}" />`;
    }).join('');

    this.innerHTML = `
      <svg viewBox="0 0 48 48" width="${size}" height="${size}" fill="none"
           stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <g stroke="var(--jur-gold, #D4A017)" opacity="0.9">${ticks}</g>

        <circle cx="24" cy="24" r="15" stroke="var(--paje-color-primary, #E67E22)" stroke-width="1.6" />

        <!-- a máscara: sobrancelha tribal, dois olhos e a marca da fala -->
        <path d="M14.5 19.5h19" stroke="var(--paje-color-primary, #E67E22)" stroke-width="2.2" />
        <path d="M16.5 19.5v-2.2h3v2.2M28.5 19.5v-2.2h3v2.2"
              stroke="var(--jur-gold, #D4A017)" stroke-width="1.6" />
        <circle cx="19" cy="25" r="2.4" fill="var(--jur-gold, #D4A017)" stroke="none" />
        <circle cx="29" cy="25" r="2.4" fill="var(--jur-gold, #D4A017)" stroke="none" />
        <path d="M19.5 31.5h9M21.5 34.5h5" stroke="var(--paje-color-primary, #E67E22)" stroke-width="1.8" />
      </svg>
    `;
  }
}

if (!customElements.get('jurupari-mark')) {
  customElements.define('jurupari-mark', JurupariMark);
}
