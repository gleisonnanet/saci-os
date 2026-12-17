/**
 * Tribo OS — <tribo-file-picker> & Interceptor Global de <input type="file">
 *
 * Substitui o diálogo nativo do navegador por uma janela integrada ao Workspace
 * do usuário (/home/<user>/Workspace) via API do Saci (no OS) ou Studio (no host).
 */

const SVG_ICONS = {
  home: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
  image: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>',
  doc: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
  download: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>',
  video: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="2" y="5" rx="2"/><path d="m16 10 6-3v10l-6-3"/></svg>',
  code: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
  folder: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#eab308" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  imageLg: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>',
  fileLg: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
};

const WORKSPACE_PLACES = [
  { label: 'Workspace', path: '', icon: SVG_ICONS.home },
  { label: 'Imagens', path: 'Pictures', icon: SVG_ICONS.image },
  { label: 'Documentos', path: 'Documents', icon: SVG_ICONS.doc },
  { label: 'Downloads', path: 'Downloads', icon: SVG_ICONS.download },
  { label: 'Vídeos', path: 'Videos', icon: SVG_ICONS.video },
  { label: 'Projetos', path: 'Projects', icon: SVG_ICONS.code },
];

function formatBytes(n) {
  const num = Number(n || 0);
  if (!num) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = num;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
  return `${v < 10 && i > 0 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}

function matchesAccept(filename, accept) {
  if (!accept || !accept.trim()) return true;
  const lower = filename.toLowerCase();
  const ext = lower.includes('.') ? '.' + lower.split('.').pop() : '';
  const tokens = accept.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  for (const tok of tokens) {
    if (tok === '*' || tok === '*/*') return true;
    if (tok.startsWith('.') && ext === tok) return true;
    if (tok === 'image/*' && /\.(png|jpe?g|webp|gif|svg|avif|bmp|ico)$/i.test(lower)) return true;
    if (tok === 'video/*' && /\.(mp4|webm|mkv|mov|ogv)$/i.test(lower)) return true;
    if (tok === 'audio/*' && /\.(mp3|wav|ogg|flac|m4a|opus)$/i.test(lower)) return true;
    if (tok === 'text/*' && /\.(txt|md|json|css|js|html|xml|csv|py|sh|yaml|yml|toml)$/i.test(lower)) return true;
  }
  return false;
}

function dataUrlToFile(dataUrl, filename) {
  const [header, b64] = dataUrl.split(',');
  const mimeMatch = /data:([^;]+);/.exec(header || '');
  const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  const bin = atob(b64 || '');
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
  return new File([arr], filename, { type: mime });
}

class TriboFilePicker extends HTMLElement {
  connectedCallback() {
    if (this._mounted) return;
    this._mounted = true;
    this.currentPath = '';
    this.entries = [];
    this.selected = new Map();
    this.accept = '';
    this.multiple = false;
    this.resolver = null;

    this.innerHTML = `
      <style>
        tribo-file-picker { display: contents; }
        .tfp-backdrop {
          position: fixed; inset: 0; z-index: 2147483500;
          pointer-events: none;
          display: flex; align-items: center; justify-content: center; padding: 1.25rem;
        }
        .tfp-backdrop[hidden] { display: none !important; }
        .tfp-dialog {
          pointer-events: auto;
          position: fixed;
          width: min(860px, 94vw); height: min(560px, 84vh);
          background: var(--paje-color-surface, #141923);
          color: var(--paje-color-text, #f0f6fc);
          border: 1px solid var(--paje-color-border, rgba(255,255,255,.22));
          border-radius: var(--paje-radius-lg, 14px);
          box-shadow: 0 28px 80px rgba(0,0,0,.72), 0 0 0 1px rgba(255,255,255,.06);
          display: grid; grid-template-rows: auto 1fr auto; overflow: hidden;
          font-family: var(--paje-font-sans, system-ui, sans-serif);
        }
        .tfp-dialog.is-minimized { display: none !important; }
        .tfp-pill {
          pointer-events: auto;
          position: fixed; right: 20px; bottom: 84px; z-index: 2147483501;
          display: inline-flex; align-items: center; gap: 8px;
          padding: 9px 14px; border-radius: 999px;
          background: var(--paje-color-surface-elevated, #181d29);
          color: var(--paje-color-text, #f0f6fc);
          border: 1px solid var(--paje-color-primary, #3b82f6);
          box-shadow: 0 14px 36px rgba(0,0,0,.6);
          font-size: 13px; font-weight: 600; cursor: pointer;
        }
        .tfp-pill[hidden] { display: none !important; }
        .tfp-head {
          display: flex; align-items: center; justify-content: space-between; gap: .75rem;
          padding: .75rem 1rem; border-bottom: 1px solid var(--paje-color-border, rgba(255,255,255,.1));
          background: var(--paje-color-surface-alt, #181d29);
          cursor: grab; user-select: none;
        }
        .tfp-head:active { cursor: grabbing; }
        .tfp-win-btns { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
        .tfp-win-btn {
          width: 26px; height: 26px; border-radius: 7px; border: 1px solid var(--paje-color-border, rgba(255,255,255,.14));
          background: transparent; color: var(--paje-color-text-muted, #94a3b8);
          display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0;
        }
        .tfp-win-btn:hover { background: rgba(255,255,255,.1); color: var(--paje-color-text, #fff); }
        .tfp-title { font-weight: 700; font-size: .96rem; display: flex; align-items: center; gap: .5rem; }
        .tfp-search {
          flex: 0 1 240px; min-width: 140px; padding: .38rem .7rem; border-radius: 999px;
          border: 1px solid var(--paje-color-border, rgba(255,255,255,.16));
          background: var(--paje-color-bg, #0d1117); color: inherit; font-size: .84rem;
        }
        .tfp-body { display: grid; grid-template-columns: 185px 1fr; min-height: 0; }
        .tfp-sidebar {
          border-right: 1px solid var(--paje-color-border, rgba(255,255,255,.1));
          padding: .65rem; display: flex; flex-direction: column; gap: 3px; overflow-y: auto;
          background: color-mix(in srgb, var(--paje-color-bg, #0d1117) 45%, transparent);
        }
        .tfp-place {
          display: flex; align-items: center; gap: .55rem; width: 100%;
          padding: .48rem .65rem; border-radius: 8px; border: 0; background: transparent;
          color: var(--paje-color-text, #f0f6fc); font-size: .84rem; cursor: pointer; text-align: left;
        }
        .tfp-place:hover { background: rgba(255,255,255,.07); }
        .tfp-place.is-active { background: color-mix(in srgb, var(--paje-color-primary, #3b82f6) 22%, transparent); color: var(--paje-color-primary, #3b82f6); font-weight: 600; }
        .tfp-main { display: grid; grid-template-rows: auto 1fr; min-height: 0; }
        .tfp-crumbs {
          display: flex; align-items: center; gap: .35rem; flex-wrap: wrap;
          padding: .55rem .9rem; border-bottom: 1px solid var(--paje-color-border, rgba(255,255,255,.08));
          font-size: .8rem; color: var(--paje-color-text-muted, #94a3b8);
        }
        .tfp-crumb {
          border: 0; background: transparent; color: inherit; cursor: pointer; padding: 2px 6px; border-radius: 6px;
        }
        .tfp-crumb:hover { background: rgba(255,255,255,.08); color: var(--paje-color-text, #fff); }
        .tfp-grid {
          padding: .85rem; overflow-y: auto;
          display: grid; grid-template-columns: repeat(auto-fill, minmax(124px, 1fr));
          gap: .65rem; align-content: start;
        }
        .tfp-item {
          display: flex; flex-direction: column; align-items: center; gap: .4rem;
          padding: .65rem .45rem; border-radius: 10px;
          border: 1px solid transparent; background: transparent; color: inherit;
          cursor: pointer; text-align: center; transition: background .12s, border-color .12s;
        }
        .tfp-item:hover { background: rgba(255,255,255,.06); border-color: var(--paje-color-border, rgba(255,255,255,.12)); }
        .tfp-item.is-selected {
          background: color-mix(in srgb, var(--paje-color-primary, #3b82f6) 20%, transparent);
          border-color: var(--paje-color-primary, #3b82f6);
        }
        .tfp-thumb {
          width: 64px; height: 56px; border-radius: 8px; object-fit: cover;
          display: flex; align-items: center; justify-content: center; font-size: 2rem;
          background: rgba(255,255,255,.04);
        }
        .tfp-name {
          font-size: .78rem; line-height: 1.25; word-break: break-word;
          display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
        }
        .tfp-meta { font-size: .7rem; color: var(--paje-color-text-muted, #94a3b8); }
        .tfp-empty { grid-column: 1 / -1; text-align: center; padding: 2.5rem 1rem; color: var(--paje-color-text-muted, #94a3b8); font-size: .88rem; }
        .tfp-foot {
          display: flex; align-items: center; justify-content: space-between; gap: .75rem;
          padding: .75rem 1.1rem; border-top: 1px solid var(--paje-color-border, rgba(255,255,255,.1));
          background: var(--paje-color-surface-alt, #181d29);
        }
        .tfp-status { font-size: .8rem; color: var(--paje-color-text-muted, #94a3b8); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .tfp-actions { display: flex; gap: .5rem; flex-shrink: 0; }
        @media (max-width: 640px) {
          .tfp-body { grid-template-columns: 1fr; }
          .tfp-sidebar { display: none; }
        }
      </style>
      <div class="tfp-backdrop" hidden>
        <div class="tfp-dialog" role="dialog" aria-label="Selecionar arquivo no Workspace">
          <header class="tfp-head">
            <div class="tfp-title"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#eab308" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg><span data-tfp-title-text>Workspace — Selecionar arquivo</span></div>
            <input type="search" class="tfp-search" placeholder="Filtrar nesta pasta…" aria-label="Filtrar arquivos">
            <div class="tfp-win-btns">
              <button type="button" class="tfp-win-btn" data-tfp-minimize title="Minimizar janela" aria-label="Minimizar">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>
              </button>
              <button type="button" class="tfp-win-btn" data-tfp-close title="Fechar" aria-label="Fechar">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
              </button>
            </div>
          </header>
          <div class="tfp-body">
            <aside class="tfp-sidebar"></aside>
            <div class="tfp-main">
              <nav class="tfp-crumbs"></nav>
              <div class="tfp-grid"></div>
            </div>
          </div>
          <footer class="tfp-foot">
            <span class="tfp-status">Escolha um arquivo do seu Workspace</span>
            <div class="tfp-actions">
              <button type="button" class="paje-btn" data-tfp-cancel>Cancelar</button>
              <button type="button" class="paje-btn paje-btn-primary" data-tfp-confirm disabled>Selecionar</button>
            </div>
          </footer>
        </div>
        <button type="button" class="tfp-pill" data-tfp-restore hidden>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#eab308" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
          <span>Seletor de Arquivos (Restaurar)</span>
        </button>
      </div>
    `;

    this.backdrop = this.querySelector('.tfp-backdrop');
    this.dialog = this.querySelector('.tfp-dialog');
    this.head = this.querySelector('.tfp-head');
    this.titleText = this.querySelector('[data-tfp-title-text]');
    this.restorePill = this.querySelector('[data-tfp-restore]');
    this.sidebar = this.querySelector('.tfp-sidebar');
    this.crumbs = this.querySelector('.tfp-crumbs');
    this.grid = this.querySelector('.tfp-grid');
    this.searchInput = this.querySelector('.tfp-search');
    this.statusEl = this.querySelector('.tfp-status');
    this.cancelBtn = this.querySelector('[data-tfp-cancel]');
    this.confirmBtn = this.querySelector('[data-tfp-confirm]');

    this.renderSidebar();
    this.searchInput.oninput = () => this.renderGrid();
    this.cancelBtn.onclick = () => this.close(null);
    this.querySelector('[data-tfp-close]').onclick = () => this.close(null);
    this.querySelector('[data-tfp-minimize]').onclick = () => {
      this.dialog.classList.add('is-minimized');
      this.restorePill.hidden = false;
    };
    this.restorePill.onclick = () => {
      this.dialog.classList.remove('is-minimized');
      this.restorePill.hidden = true;
    };
    this.confirmBtn.onclick = () => this.confirmSelection();

    // Arrastar janela flutuante livremente pelo Desktop
    let drag = null;
    this.head.addEventListener('pointerdown', (e) => {
      if (e.target.closest('input, button')) return;
      const r = this.dialog.getBoundingClientRect();
      this.dialog.style.left = `${r.left}px`;
      this.dialog.style.top = `${r.top}px`;
      this.dialog.style.margin = '0';
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      try { this.head.setPointerCapture(e.pointerId); } catch {}
    });
    this.head.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const x = Math.max(8, Math.min(window.innerWidth - 140, e.clientX - drag.dx));
      const y = Math.max(8, Math.min(window.innerHeight - 60, e.clientY - drag.dy));
      this.dialog.style.left = `${x}px`;
      this.dialog.style.top = `${y}px`;
    });
    this.head.addEventListener('pointerup', () => { drag = null; });
    this.head.addEventListener('pointercancel', () => { drag = null; });
    window.addEventListener('keydown', (e) => {
      if (!this.backdrop.hidden && e.key === 'Escape') this.close(null);
    });
  }

  async apiEndpoints() {
    if (this._apiBase) return this._apiBase;
    // Detecta se estamos no Tribo OS (Saci API) ou no Tribo OS Studio
    for (const base of ['/api/apps/saci', '/api/studio/workspace']) {
      try {
        const r = await fetch(`${base}/pastas?path=`, { cache: 'no-store' });
        if (r.ok) { this._apiBase = base; return base; }
      } catch {}
    }
    return '/api/apps/saci';
  }

  renderSidebar() {
    this.sidebar.innerHTML = WORKSPACE_PLACES.map(p => `
      <button type="button" class="tfp-place ${this.currentPath === p.path ? 'is-active' : ''}" data-place="${p.path}">
        <span>${p.icon}</span><span>${p.label}</span>
      </button>
    `).join('');
    for (const btn of this.sidebar.querySelectorAll('[data-place]')) {
      btn.onclick = () => this.navigate(btn.dataset.place);
    }
  }

  renderCrumbs() {
    const parts = this.currentPath ? this.currentPath.split('/').filter(Boolean) : [];
    const items = [`<button type="button" class="tfp-crumb" data-crumb="">Workspace</button>`];
    let acc = '';
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      items.push('<span>/</span>', `<button type="button" class="tfp-crumb" data-crumb="${acc}">${part}</button>`);
    }
    this.crumbs.innerHTML = items.join('');
    for (const b of this.crumbs.querySelectorAll('[data-crumb]')) {
      b.onclick = () => this.navigate(b.dataset.crumb);
    }
  }

  async navigate(path) {
    this.currentPath = String(path || '').replace(/^\/+|\/+$/g, '');
    this.selected.clear();
    this.confirmBtn.disabled = true;
    this.renderSidebar();
    this.renderCrumbs();
    this.grid.innerHTML = '<div class="tfp-empty">Carregando pasta…</div>';
    try {
      const base = await this.apiEndpoints();
      const res = await fetch(`${base}/pastas?path=${encodeURIComponent(this.currentPath)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = await res.json();
      this.entries = Array.isArray(rows) ? rows : [];
      this.renderGrid();
    } catch (err) {
      this.entries = [];
      this.grid.innerHTML = `<div class="tfp-empty">Não foi possível abrir o Workspace (${err.message}).</div>`;
    }
  }

  renderGrid() {
    const q = (this.searchInput.value || '').trim().toLowerCase();
    const visible = this.entries
      .filter(e => !q || String(e.name || '').toLowerCase().includes(q))
      .filter(e => e.type === 'dir' || matchesAccept(e.name || '', this.accept))
      .sort((a, b) => (a.type === b.type ? String(a.name).localeCompare(String(b.name)) : a.type === 'dir' ? -1 : 1));

    if (!visible.length) {
      this.grid.innerHTML = '<div class="tfp-empty">Nenhum arquivo compatível nesta pasta.</div>';
      return;
    }

    this.grid.innerHTML = '';
    for (const item of visible) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tfp-item' + (this.selected.has(item.path) ? ' is-selected' : '');
      const thumbHtml = item.thumbnail
        ? `<img class="tfp-thumb" src="${item.thumbnail}" alt="">`
        : `<div class="tfp-thumb">${item.type === 'dir' ? SVG_ICONS.folder : /\.(png|jpe?g|webp|gif|svg)$/i.test(item.name) ? SVG_ICONS.imageLg : SVG_ICONS.fileLg}</div>`;
      btn.innerHTML = `
        ${thumbHtml}
        <span class="tfp-name"></span>
        <span class="tfp-meta">${item.type === 'dir' ? 'Pasta' : formatBytes(item.size)}</span>
      `;
      btn.querySelector('.tfp-name').textContent = item.name;
      btn.onclick = () => {
        if (item.type === 'dir') {
          this.navigate(item.path);
          return;
        }
        if (!this.multiple) this.selected.clear();
        if (this.selected.has(item.path)) this.selected.delete(item.path);
        else this.selected.set(item.path, item);
        this.confirmBtn.disabled = this.selected.size === 0;
        this.statusEl.textContent = this.selected.size
          ? `${this.selected.size} selecionado(s): ${Array.from(this.selected.values()).map(i => i.name).join(', ')}`
          : 'Escolha um arquivo do seu Workspace';
        this.renderGrid();
      };
      btn.ondblclick = () => {
        if (item.type !== 'dir') {
          this.selected.clear();
          this.selected.set(item.path, item);
          this.confirmSelection();
        }
      };
      this.grid.appendChild(btn);
    }
  }

  async confirmSelection() {
    if (!this.selected.size) return;
    this.confirmBtn.disabled = true;
    this.statusEl.textContent = 'Carregando arquivo do Workspace…';
    try {
      const base = await this.apiEndpoints();
      const files = [];
      const paths = [];
      for (const item of this.selected.values()) {
        const res = await fetch(`${base}/conteudo?path=${encodeURIComponent(item.path)}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = await res.json();
        if (payload.src && payload.src.startsWith('data:')) {
          files.push(dataUrlToFile(payload.src, item.name));
        } else {
          files.push(new File([payload.content || ''], item.name, { type: 'text/plain;charset=utf-8' }));
        }
        paths.push(item.path);
      }
      this.close({ files, paths });
    } catch (err) {
      this.statusEl.textContent = `Erro ao ler arquivo: ${err.message}`;
      this.confirmBtn.disabled = false;
    }
  }

  open({ accept = '', multiple = false, startPath = '' } = {}) {
    this.accept = accept;
    this.multiple = multiple;
    this.searchInput.value = '';
    if (this.titleText) {
      this.titleText.textContent = multiple
        ? 'Workspace — Selecionar arquivos (múltiplos)'
        : 'Workspace — Selecionar arquivo';
    }
    this.dialog.classList.remove('is-minimized');
    this.restorePill.hidden = true;
    this.dialog.style.left = '';
    this.dialog.style.top = '';
    this.backdrop.hidden = false;
    const initial = startPath || (accept.includes('image') ? 'Pictures' : '');
    this.navigate(initial);
    return new Promise((resolve) => { this.resolver = resolve; });
  }

  close(result) {
    this.backdrop.hidden = true;
    this.dialog.classList.remove('is-minimized');
    this.restorePill.hidden = true;
    const fn = this.resolver;
    this.resolver = null;
    if (fn) fn(result);
  }
}

if (!customElements.get('tribo-file-picker')) {
  customElements.define('tribo-file-picker', TriboFilePicker);
}

export function getTriboFilePicker() {
  let el = document.querySelector('tribo-file-picker');
  if (!el) {
    el = document.createElement('tribo-file-picker');
    document.body.appendChild(el);
  }
  return el;
}

const _pendingRemotePicks = new Map();

function openViaTopWindow(opts) {
  return new Promise((resolve) => {
    const requestId = `tfp_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    _pendingRemotePicks.set(requestId, resolve);
    window.top.postMessage({ type: 'tribo:file-picker:open', requestId, ...opts }, '*');
  });
}

function installGlobalFilePickerBridge() {
  if (window.__triboFileBridgeInstalled) return;
  window.__triboFileBridgeInstalled = true;

  window.addEventListener('message', async (ev) => {
    const data = ev.data;
    if (!data || typeof data !== 'object') return;

    // Resposta recebida pelo iframe chamador
    if (data.type === 'tribo:file-picker:result' && data.requestId) {
      const resolve = _pendingRemotePicks.get(data.requestId);
      if (!resolve) return;
      _pendingRemotePicks.delete(data.requestId);
      if (!data.files || !data.files.length) {
        resolve(null);
        return;
      }
      const files = data.files.map((f) => new File([f.buffer], f.name, { type: f.type || 'application/octet-stream' }));
      resolve({ files, paths: data.paths || [] });
      return;
    }

    // Pedido recebido pelo Desktop (window.top) vindo de qualquer app/iframe
    if (window.top === window && data.type === 'tribo:file-picker:open' && data.requestId && ev.source) {
      const picker = getTriboFilePicker();
      const picked = await picker.open({
        accept: data.accept || '',
        multiple: !!data.multiple,
        startPath: data.startPath || ''
      });
      if (!picked || !picked.files?.length) {
        ev.source.postMessage({ type: 'tribo:file-picker:result', requestId: data.requestId, files: [], paths: [] }, '*');
        return;
      }
      const serialized = [];
      const transfer = [];
      for (const f of picked.files) {
        const buf = await f.arrayBuffer();
        serialized.push({ name: f.name, type: f.type || 'application/octet-stream', buffer: buf });
        transfer.push(buf);
      }
      ev.source.postMessage({
        type: 'tribo:file-picker:result',
        requestId: data.requestId,
        files: serialized,
        paths: picked.paths || []
      }, '*', transfer);
    }
  });
}

export function installTriboFileInputInterceptor() {
  if (window.__triboFileInterceptorInstalled) return;
  window.__triboFileInterceptorInstalled = true;
  installGlobalFilePickerBridge();

  document.addEventListener('click', async (evt) => {
    const input = evt.target && evt.target.closest ? evt.target.closest('input[type="file"]') : null;
    if (!input || input.disabled || input.hasAttribute('data-native-file')) return;
    evt.preventDefault();
    evt.stopImmediatePropagation();
    const opts = {
      accept: input.accept || '',
      multiple: !!input.multiple,
      startPath: input.dataset.workspacePath || ''
    };
    const picked = (window.top && window.top !== window)
      ? await openViaTopWindow(opts)
      : await getTriboFilePicker().open(opts);
    if (!picked || !picked.files?.length) return;
    const dt = new DataTransfer();
    for (const f of picked.files) dt.items.add(f);
    input.files = dt.files;
    input.dataset.triboPath = picked.paths[0] || '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, true);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', installTriboFileInputInterceptor);
  } else {
    installTriboFileInputInterceptor();
  }
}
