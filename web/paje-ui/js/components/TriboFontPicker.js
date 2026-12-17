/**
 * Tribo OS — <tribo-font-picker>
 * Seletor de fontes pesquisável com pré-visualização real (substitui <select> gigante).
 */

class TriboFontPicker extends HTMLElement {
  constructor() {
    super();
    this._fonts = [];
    this._value = '';
    this._open = false;
  }

  connectedCallback() {
    if (this._mounted) return;
    this._mounted = true;
    this.innerHTML = `
      <style>
        tribo-font-picker { display: block; position: relative; }
        .tfon-trigger {
          width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px;
          padding: .48rem .75rem; min-height: 38px; border-radius: var(--paje-radius-md, 10px);
          border: 1px solid var(--paje-color-border, rgba(255,255,255,.16));
          background: var(--paje-color-surface-alt, #181d29); color: var(--paje-color-text, #f0f6fc);
          cursor: pointer; text-align: left; font-size: .88rem;
        }
        .tfon-trigger:hover { border-color: var(--paje-color-primary, #3b82f6); }
        .tfon-trigger-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .tfon-panel {
          position: absolute; left: 0; right: 0; top: calc(100% + 6px); z-index: 900;
          background: var(--paje-color-surface, #141923);
          border: 1px solid var(--paje-color-border, rgba(255,255,255,.18));
          border-radius: 12px; box-shadow: 0 20px 50px rgba(0,0,0,.6);
          padding: 8px; display: grid; gap: 6px;
        }
        .tfon-panel[hidden] { display: none !important; }
        .tfon-search {
          width: 100%; padding: .42rem .68rem; border-radius: 8px;
          border: 1px solid var(--paje-color-border, rgba(255,255,255,.16));
          background: var(--paje-color-bg, #0d1117); color: var(--paje-color-text, #f0f6fc);
          font-size: .84rem; outline: none;
        }
        .tfon-search:focus { border-color: var(--paje-color-primary, #3b82f6); }
        .tfon-list {
          max-height: 240px; overflow-y: auto; display: grid; gap: 2px;
        }
        .tfon-opt {
          display: flex; align-items: center; justify-content: space-between; gap: 8px;
          width: 100%; padding: .46rem .65rem; border-radius: 8px; border: 0;
          background: transparent; color: var(--paje-color-text, #f0f6fc);
          cursor: pointer; text-align: left; font-size: .9rem;
        }
        .tfon-opt:hover { background: rgba(255,255,255,.07); }
        .tfon-opt.is-selected {
          background: color-mix(in srgb, var(--paje-color-primary, #3b82f6) 22%, transparent);
          color: var(--paje-color-primary, #3b82f6); font-weight: 600;
        }
        .tfon-sample { font-size: .78rem; color: var(--paje-color-text-muted, #94a3b8); }
      </style>
      <button type="button" class="tfon-trigger" aria-haspopup="listbox" aria-expanded="false">
        <span class="tfon-trigger-name">Selecionar fonte…</span>
        <span style="opacity:.65;font-size:.75rem;">▾</span>
      </button>
      <div class="tfon-panel" hidden>
        <input type="search" class="tfon-search" placeholder="Buscar fonte…" aria-label="Buscar fonte">
        <div class="tfon-list" role="listbox"></div>
      </div>
    `;

    this.trigger = this.querySelector('.tfon-trigger');
    this.triggerName = this.querySelector('.tfon-trigger-name');
    this.panel = this.querySelector('.tfon-panel');
    this.search = this.querySelector('.tfon-search');
    this.list = this.querySelector('.tfon-list');

    this.trigger.onclick = () => this.toggle();
    this.search.oninput = () => this.renderList();
    document.addEventListener('pointerdown', (e) => {
      if (this._open && !this.contains(e.target)) this.close();
    });
    this.render();
  }

  setFonts(fonts) {
    this._fonts = Array.isArray(fonts) ? fonts : [];
    if (!this._value && this._fonts.length) this._value = this._fonts[0].name;
    this.render();
  }

  get value() { return this._value; }
  set value(v) {
    this._value = v || '';
    this.render();
  }

  toggle() {
    this._open ? this.close() : this.open();
  }

  open() {
    this._open = true;
    this.panel.hidden = false;
    this.trigger.setAttribute('aria-expanded', 'true');
    this.search.value = '';
    this.renderList();
    setTimeout(() => this.search.focus(), 15);
  }

  close() {
    this._open = false;
    if (this.panel) this.panel.hidden = true;
    if (this.trigger) this.trigger.setAttribute('aria-expanded', 'false');
  }

  render() {
    if (!this._mounted) return;
    const found = this._fonts.find(f => f.name === this._value);
    this.triggerName.textContent = found ? found.name : (this._value || 'Selecionar fonte…');
    if (found?.family) this.triggerName.style.fontFamily = found.family;
    if (this._open) this.renderList();
  }

  renderList() {
    const q = (this.search.value || '').trim().toLowerCase();
    const filtered = this._fonts.filter(f => !q || f.name.toLowerCase().includes(q));
    if (!filtered.length) {
      this.list.innerHTML = '<div style="padding:10px;text-align:center;font-size:12px;color:var(--paje-color-text-muted);">Nenhuma fonte encontrada.</div>';
      return;
    }
    this.list.innerHTML = '';
    for (const f of filtered) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tfon-opt' + (f.name === this._value ? ' is-selected' : '');
      btn.innerHTML = `<span style="font-family:${f.family};">${f.name}</span><span class="tfon-sample" style="font-family:${f.family};">Aa Bb 123</span>`;
      btn.onclick = () => {
        this._value = f.name;
        this.render();
        this.close();
        this.dispatchEvent(new Event('change', { bubbles: true }));
      };
      this.list.appendChild(btn);
    }
  }
}

if (!customElements.get('tribo-font-picker')) {
  customElements.define('tribo-font-picker', TriboFontPicker);
}
