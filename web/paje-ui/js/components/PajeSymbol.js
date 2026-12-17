/**
 * Pajé UI — <paje-symbol>
 *
 * Símbolos vetoriais da interface (barras, menus, botões, transporte de mídia),
 * desenhados em traço sobre uma grade de 24px e pintados com `currentColor`.
 *
 * Divisão de papéis dentro do Pajé OS:
 *   <paje-symbol> é o cromo das aplicações — precisa ser nítido e legível a
 *   14-18px e acompanhar a cor do texto;
 *   <paje-icon> exibe os ícones ilustrados gerados em paje-branding, para o
 *   conteúdo (arquivos, tipos, capas), onde o traço tribal aparece grande.
 */

const P = {
  /* navegação */
  back: '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
  forward: '<path d="M5 12h14"/><path d="M12 5l7 7-7 7"/>',
  up: '<path d="M12 20V4"/><path d="M5 11l7-7 7 7"/>',
  refresh: '<path d="M21 4v6h-6"/><path d="M3 20v-6h6"/><path d="M19.4 9A8 8 0 0 0 5.6 6.6L3 9"/><path d="M4.6 15A8 8 0 0 0 18.4 17.4L21 15"/>',
  'chevron-right': '<path d="M9 5l7 7-7 7"/>',
  'chevron-down': '<path d="M5 9l7 7 7-7"/>',

  /* ações */
  search: '<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5L16.2 16.2"/>',
  close: '<path d="M18 6L6 18"/><path d="M6 6l12 12"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  check: '<path d="M5 13l4 4L19 7"/>',
  more: '<circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  sort: '<path d="M4 7h10"/><path d="M4 12h7"/><path d="M4 17h4"/><path d="M17 5v14"/><path d="M14 16l3 3 3-3"/>',
  filter: '<path d="M4 5h16l-6.2 7.3V19l-3.6 1.8v-8.5z"/>',
  edit: '<path d="M4.5 19.5h3.8L20 7.8a2.6 2.6 0 0 0-3.8-3.8L4.5 15.7z"/><path d="M14.8 5.5l3.7 3.7"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M6 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1"/>',
  cut: '<circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="18" r="2.5"/><path d="M8.3 16.2L19 3"/><path d="M15.7 16.2L5 3"/>',
  paste: '<path d="M9 4h6v3H9z"/><path d="M9 5.5H7a2 2 0 0 0-2 2V20a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.5a2 2 0 0 0-2-2h-2"/>',
  trash: '<path d="M4 7h16"/><path d="M9.5 7V4.8h5V7"/><path d="M6.5 7l.9 12.4a1.6 1.6 0 0 0 1.6 1.5h6a1.6 1.6 0 0 0 1.6-1.5L17.5 7"/>',
  restore: '<path d="M3 4v6h6"/><path d="M3.9 13.5a8.5 8.5 0 1 0 1.6-6.1"/>',
  share: '<path d="M10.5 13.5a4.5 4.5 0 0 0 6.4 0l2.6-2.6a4.5 4.5 0 1 0-6.4-6.4l-1.3 1.3"/><path d="M13.5 10.5a4.5 4.5 0 0 0-6.4 0l-2.6 2.6a4.5 4.5 0 1 0 6.4 6.4l1.3-1.3"/>',
  star: '<path d="M12 3.5l2.6 5.6 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.9l6-.8z"/>',
  'eye-off': '<path d="M3 3l18 18"/><path d="M10.6 5.3A9.6 9.6 0 0 1 12 5.2c5 0 8.6 3.5 9.8 6.8a12 12 0 0 1-3 4.2"/><path d="M6.2 7.4A12.4 12.4 0 0 0 2.2 12c1.2 3.3 4.8 6.8 9.8 6.8a10 10 0 0 0 3.9-.8"/><path d="M9.8 10a3 3 0 0 0 4.2 4.2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11.2V16.5"/><path d="M12 7.8h.01"/>',
  keyboard: '<rect x="2.2" y="6" width="19.6" height="12" rx="2"/><path d="M6.5 9.6h.01M9.8 9.6h.01M13.1 9.6h.01M16.4 9.6h.01"/><path d="M6.5 12.9h.01M9.8 12.9h.01M13.1 12.9h.01M16.4 12.9h.01"/><path d="M8.5 15.6h7"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
  theme: '<path d="M20.5 14.3A8.6 8.6 0 0 1 9.7 3.5a8.6 8.6 0 1 0 10.8 10.8z"/>',

  /* exibição */
  'view-grid': '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  'view-list': '<path d="M9 6h12"/><path d="M9 12h12"/><path d="M9 18h12"/><circle cx="4.5" cy="6" r="1.3" fill="currentColor" stroke="none"/><circle cx="4.5" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="4.5" cy="18" r="1.3" fill="currentColor" stroke="none"/>',
  'view-details': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9.5h18"/><path d="M9.5 9.5V20"/>',
  'view-columns': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/>',
  split: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
  'panel-right': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  'panel-left': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  terminal: '<rect x="2.5" y="4" width="19" height="16" rx="2"/><path d="M6.5 9.5l3 2.5-3 2.5"/><path d="M12.5 15h5"/>',
  'zoom-in': '<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5L16.2 16.2"/><path d="M11 8.4v5.2M8.4 11h5.2"/>',
  'zoom-out': '<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5L16.2 16.2"/><path d="M8.4 11h5.2"/>',

  /* locais */
  home: '<path d="M3.5 10.8L12 3.5l8.5 7.3"/><path d="M5.8 9.5V20h12.4V9.5"/><path d="M10 20v-5h4v5"/>',
  folder: '<path d="M3 7.5A2 2 0 0 1 5 5.5h3.8l2 2.4H19a2 2 0 0 1 2 2v8.6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  desktop: '<rect x="2.5" y="4" width="19" height="12.5" rx="2"/><path d="M8.5 20.5h7"/><path d="M12 16.5v4"/>',
  document: '<path d="M13.5 3.5H7A2 2 0 0 0 5 5.5v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9z"/><path d="M13.5 3.5V9H19"/><path d="M8.5 13.5h7M8.5 17h4.5"/>',
  download: '<path d="M12 3.5v11"/><path d="M7.5 10.5l4.5 4.5 4.5-4.5"/><path d="M4.5 20.5h15"/>',
  image: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="8.6" cy="9.8" r="1.6"/><path d="M21 15.5l-4.8-4.8L6 19.5"/>',
  music: '<path d="M9 17.5V5.2l11-1.9v12.4"/><circle cx="6.6" cy="17.7" r="2.6"/><circle cx="17.4" cy="15.9" r="2.6"/>',
  video: '<rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="M10.2 9.3l4.8 2.7-4.8 2.7z"/>',
  code: '<path d="M8.5 8.5L4.5 12l4 3.5"/><path d="M15.5 8.5l4 3.5-4 3.5"/><path d="M13.5 5l-3 14"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7v5.4l3.4 2"/>',
  disk: '<rect x="2.5" y="6.5" width="19" height="11" rx="2"/><path d="M2.5 12.5h19"/><circle cx="6.6" cy="15" r="1.1" fill="currentColor" stroke="none"/><circle cx="10" cy="15" r="1.1" fill="currentColor" stroke="none"/>',
  tab: '<path d="M3 19.5V7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  play: '<path d="M7.8 4.9l11.4 7.1-11.4 7.1z"/>',
  stop: '<rect x="6.4" y="6.4" width="11.2" height="11.2" rx="2"/>',

  /* tipos de arquivo (linhas de lista e detalhes) */
  file: '<path d="M13.5 3.5H7A2 2 0 0 0 5 5.5v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9z"/><path d="M13.5 3.5V9H19"/>',
  archive: '<rect x="3.2" y="4" width="17.6" height="5" rx="1.5"/><path d="M5.2 9v9.5a2 2 0 0 0 2 2h9.6a2 2 0 0 0 2-2V9"/><path d="M10 13.2h4"/>',
  package: '<path d="M12 2.9l8.4 4.5v9.2L12 21.1 3.6 16.6V7.4z"/><path d="M3.6 7.4L12 12l8.4-4.6"/><path d="M12 12v9.1"/>',
  sheet: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9.4h18M3 14.7h18M9.2 9.4V20"/>',
  config: '<path d="M3.5 7.5h8M17.5 7.5h3M3.5 16.5h3M12.5 16.5h8"/><circle cx="14.2" cy="7.5" r="2.3"/><circle cx="9.2" cy="16.5" r="2.3"/>',
  font: '<path d="M5.2 19.5L11 4.5h2l5.8 15"/><path d="M7.8 14.5h8.4"/>',
  secure: '<rect x="4.5" y="10.4" width="15" height="10.1" rx="2"/><path d="M8 10.4V7.9a4 4 0 0 1 8 0v2.5"/>',
/* transporte e mídia */
  'play-fill': '<path fill="currentColor" stroke="none" d="M7.6 4.7l12 7.3-12 7.3z"/>',
  pause: '<rect x="7" y="4.8" width="3.6" height="14.4" rx="1.1" fill="currentColor" stroke="none"/><rect x="13.4" y="4.8" width="3.6" height="14.4" rx="1.1" fill="currentColor" stroke="none"/>',
  'skip-back': '<path fill="currentColor" stroke="none" d="M18.6 5.2v13.6L9 12z"/><rect x="4.8" y="5.2" width="2.4" height="13.6" rx="1.1" fill="currentColor" stroke="none"/>',
  'skip-forward': '<path fill="currentColor" stroke="none" d="M5.4 5.2v13.6L15 12z"/><rect x="16.8" y="5.2" width="2.4" height="13.6" rx="1.1" fill="currentColor" stroke="none"/>',
  shuffle: '<path d="M3 6.8h3.4l10.2 10.4H21"/><path d="M3 17.2h3.4l3.3-3.4"/><path d="M14.4 9.4l2.2-2.2H21"/><path d="M18.2 4.2L21 7.2l-2.8 3"/><path d="M18.2 14.2l2.8 3-2.8 3"/>',
  repeat: '<path d="M4 10V8.4A2.6 2.6 0 0 1 6.6 5.8H18"/><path d="M15.2 3l2.9 2.8-2.9 2.8"/><path d="M20 14v1.6a2.6 2.6 0 0 1-2.6 2.6H6"/><path d="M8.8 21l-2.9-2.8 2.9-2.8"/>',
  'repeat-one': '<path d="M4 10V8.4A2.6 2.6 0 0 1 6.6 5.8H18"/><path d="M15.2 3l2.9 2.8-2.9 2.8"/><path d="M20 14v1.6a2.6 2.6 0 0 1-2.6 2.6H6"/><path d="M8.8 21l-2.9-2.8 2.9-2.8"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
  volume: '<path d="M11.2 5.2L6.6 9H3.4v6h3.2l4.6 3.8z"/><path d="M14.8 9.2a4 4 0 0 1 0 5.6"/><path d="M17.6 6.5a8 8 0 0 1 0 11"/>',
  'volume-low': '<path d="M11.2 5.2L6.6 9H3.4v6h3.2l4.6 3.8z"/><path d="M14.8 9.2a4 4 0 0 1 0 5.6"/>',
  'volume-mute': '<path d="M11.2 5.2L6.6 9H3.4v6h3.2l4.6 3.8z"/><path d="M15.4 9.6l5 4.8"/><path d="M20.4 9.6l-5 4.8"/>',
  heart: '<path d="M12 20.2c-1.1-.8-7.6-5-7.6-9.8a4.2 4.2 0 0 1 7.6-2.5 4.2 4.2 0 0 1 7.6 2.5c0 4.8-6.5 9-7.6 9.8z"/>',
  'heart-fill': '<path fill="currentColor" stroke="none" d="M12 20.4c-1.2-.8-7.8-5.1-7.8-10a4.3 4.3 0 0 1 7.8-2.6 4.3 4.3 0 0 1 7.8 2.6c0 4.9-6.6 9.2-7.8 10z"/>',
  /* correio */
  send: '<path d="M21.4 2.6L2.9 10.1l7.3 2.7 2.7 7.3z"/><path d="M21.4 2.6L10.2 12.8"/>',
  reply: '<path d="M9.5 5.4L3.4 11l6.1 5.6"/><path d="M3.4 11h8.9a7.2 7.2 0 0 1 7.2 7.2v1.4"/>',
  'reply-all': '<path d="M7.4 5.4L1.6 11l5.8 5.6"/><path d="M13 5.4L7.2 11 13 16.6"/><path d="M7.2 11h6.9a7.2 7.2 0 0 1 7.2 7.2v1.4"/>',
  'mail-forward': '<path d="M14.5 5.4L20.6 11l-6.1 5.6"/><path d="M20.6 11h-8.9a7.2 7.2 0 0 0-7.2 7.2v1.4"/>',
  'star-fill': '<path fill="currentColor" stroke="none" d="M12 3.2l2.7 5.8 6.3.85-4.6 4.4 1.15 6.3L12 17.45 6.45 20.55 7.6 14.25 3 9.85l6.3-.85z"/>',
  queue: '<path d="M3 6.4h12M3 11.2h12M3 16h7.5"/><path d="M17.2 13.2l4.4 2.9-4.4 2.9z"/>',
  library: '<rect x="3.2" y="4.6" width="3.5" height="15" rx="1.1"/><rect x="8.6" y="4.6" width="3.5" height="15" rx="1.1"/><path d="M15 6.2l3.4-.9 3.4 13.4-3.4.9z"/>',
  album: '<circle cx="12" cy="12" r="8.8"/><circle cx="12" cy="12" r="2.3"/>',
  artist: '<rect x="9" y="2.8" width="6" height="10.8" rx="3"/><path d="M5.6 11.6a6.4 6.4 0 0 0 12.8 0"/><path d="M12 18v3.2"/>',
  expand: '<path d="M9.2 3.6H3.6v5.6"/><path d="M14.8 20.4h5.6v-5.6"/><path d="M3.6 3.6l6.2 6.2"/><path d="M20.4 20.4l-6.2-6.2"/>',
  collapse: '<path d="M3.6 9.2h5.6V3.6"/><path d="M20.4 14.8h-5.6v5.6"/><path d="M9.2 9.2L3.6 3.6"/><path d="M14.8 14.8l5.6 5.6"/>',
  devices: '<rect x="2.4" y="4.6" width="13" height="9.6" rx="2"/><rect x="16.6" y="8.6" width="5" height="10.8" rx="1.6"/><path d="M6 18.4h5"/>',
  waveform: '<path d="M3 11v2M7 7.5v9M11 4.5v15M15 8.5v7M19 10v4"/>'
};

export class PajeSymbol extends HTMLElement {
  static get observedAttributes() {
    return ['name', 'size'];
  }

  connectedCallback() {
    this.render();
  }

  attributeChangedCallback() {
    if (this.isConnected) this.render();
  }

  render() {
    const name = this.getAttribute('name') || 'info';
    const size = this.getAttribute('size') || '16';
    const paths = P[name] || P.info;

    this.style.display = 'inline-flex';
    this.style.alignItems = 'center';
    this.style.justifyContent = 'center';
    this.style.width = `${size}px`;
    this.style.height = `${size}px`;
    this.style.flex = '0 0 auto';
    this.setAttribute('aria-hidden', 'true');

    this.innerHTML = `
      <svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none"
           stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
        ${paths}
      </svg>
    `;
  }
}

if (!customElements.get('paje-symbol')) {
  customElements.define('paje-symbol', PajeSymbol);
}
