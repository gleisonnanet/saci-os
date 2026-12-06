/**
 * Pajé UI — <paje-icon> Web Component
 * Exibe ícones do sistema Pajé Linux por nome (ex: <paje-icon name="files" size="24"></paje-icon>).
 *
 * A imagem é buscada na menor resolução que ainda atende ao tamanho pedido
 * (considerando a densidade da tela), evitando baixar o master de 768px para
 * desenhar um ícone de 16px.
 */

import { PajeElement } from '../core/PajeElement.js';

/** Resoluções disponíveis em paje-branding/output/icons. */
const AVAILABLE_SIZES = [32, 64, 128, 256, 512];

/**
 * O caminho dos ícones sai do próprio módulo, não do documento.
 *
 * Um componente do design system não sabe — nem deve saber — em que
 * profundidade mora a página que o usa. Enquanto todos os apps estavam na
 * raiz, `../paje-branding` funcionava por coincidência; bastou movê-los para
 * `app/` e os ícones de pasta do Saci viraram 404.
 *
 * `import.meta.url` é o endereço deste arquivo, e a conta a partir dele vale
 * de qualquer lugar.
 */
const DEFAULT_ICON_ROOT = new URL('../../../paje-branding/output/icons', import.meta.url).href;

export class PajeIcon extends PajeElement {
  static get observedAttributes() {
    return ['name', 'size', 'base-path'];
  }

  attributeChangedCallback() {
    if (this.isConnected) this.render();
  }

  /** Menor arquivo que cobre o tamanho de exibição na densidade atual. */
  static resolveBucket(displaySize) {
    const density = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
    const target = displaySize * Math.min(density, 2);
    return AVAILABLE_SIZES.find(size => size >= target) || 'master';
  }

  render() {
    const name = this.getAttribute('name') || 'mime-unknown';
    const size = parseInt(this.getAttribute('size') || '24', 10);

    // base-path explícito continua tendo precedência, como antes.
    const explicitBase = this.getAttribute('base-path');
    const base = explicitBase || `${DEFAULT_ICON_ROOT}/${PajeIcon.resolveBucket(size)}`;

    this.style.display = 'inline-flex';
    this.style.alignItems = 'center';
    this.style.justifyContent = 'center';
    this.style.width = `${size}px`;
    this.style.height = `${size}px`;
    this.style.flex = '0 0 auto';
    this.setAttribute('role', 'img');
    this.setAttribute('aria-label', name);

    this.innerHTML = `
      <img src="${base}/${name}.png" alt="" width="${size}" height="${size}"
           loading="lazy" decoding="async"
           style="width:100%;height:100%;object-fit:contain;" />
    `;

    // Ícone ausente não deve deixar um retângulo quebrado na interface.
    const img = this.firstElementChild;
    img.addEventListener('error', () => {
      img.remove();
      this.innerHTML = `<span style="font-size:${Math.round(size * 0.8)}px;line-height:1;opacity:0.5;">◻</span>`;
    }, { once: true });
  }
}

if (!customElements.get('paje-icon')) {
  customElements.define('paje-icon', PajeIcon);
}
