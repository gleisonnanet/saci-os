/**
 * TriboSelect — Galeria modal pesquisável global para qualquer <select> com > 10 opções.
 *
 * Em vez de tentar cancelar o popup nativo do Firefox (que abre no nível do widget
 * Gecko), observa o DOM via MutationObserver e substitui visualmente qualquer
 * `<select>` com mais de 10 `<option>`s (ou `data-tribo-picker="1"`) por um botão
 * gatilho sincronizado que abre o modal de galeria pesquisável do Tribo OS.
 *
 * O `<select>` original permanece no DOM (oculto) mantendo 100% de compatibilidade
 * com `.value`, `.options`, `.add()`, formulários e eventos `input`/`change`.
 */

const THRESHOLD = 10;

function ensureTriggerStyle() {
  if (document.getElementById('tribo-select-trigger-style')) return;
  const style = document.createElement('style');
  style.id = 'tribo-select-trigger-style';
  style.textContent = `
    .tribo-select-trigger {
      display: inline-flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 34px;
      padding: 5px 10px;
      border-radius: var(--paje-radius-md, 8px);
      border: 1px solid var(--paje-color-border, rgba(255,255,255,0.16));
      background: var(--paje-color-surface-alt, var(--paje-surface-alt, #181d29));
      color: var(--paje-color-text, var(--paje-text, #f1f5f9));
      font: inherit;
      font-size: 12.5px;
      cursor: pointer;
      text-align: left;
      box-sizing: border-box;
      max-width: 100%;
      transition: border-color .15s ease, background .15s ease;
    }
    .tribo-select-trigger:hover {
      border-color: var(--paje-color-primary, #3b82f6);
      background: rgba(255,255,255,0.06);
    }
    .tribo-select-trigger:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .tribo-select-trigger-left {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
      flex: 1;
    }
    .tribo-select-trigger-ico {
      width: 18px;
      height: 18px;
      border-radius: 4px;
      object-fit: contain;
      flex-shrink: 0;
    }
    .tribo-select-trigger-label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .tribo-select-trigger-right {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      flex-shrink: 0;
      opacity: 0.78;
    }
    .tribo-select-trigger-count {
      font-size: 10.5px;
      padding: 1px 6px;
      border-radius: 999px;
      background: rgba(255,255,255,0.09);
    }
  `;
  (document.head || document.documentElement).appendChild(style);
}

class TriboSelectModal extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._target = null;
    this._items = [];
    this._filtered = [];
    this._activeIdx = 0;
    this._open = false;
    this._onKeyDown = (e) => {
      if (!this._open) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        this._move(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this._move(-1);
      } else if (e.key === 'Enter' && this._filtered.length) {
        e.preventDefault();
        this._commit(this._filtered[this._activeIdx] || this._filtered[0]);
      }
    };
  }

  connectedCallback() {
    if (this._rendered) return;
    this._rendered = true;
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          position: fixed;
          inset: 0;
          z-index: 2147483100;
          display: none;
          align-items: center;
          justify-content: center;
          background: rgba(6, 9, 15, 0.62);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          font-family: var(--paje-font-sans, system-ui, -apple-system, sans-serif);
          padding: 16px;
          box-sizing: border-box;
        }
        :host([open]) { display: flex; }
        .dialog {
          width: min(680px, 94vw);
          max-height: min(580px, 86vh);
          display: flex;
          flex-direction: column;
          border-radius: 16px;
          background: var(--paje-color-surface-elevated, var(--paje-surface-elevated, #141923));
          color: var(--paje-color-text, var(--paje-text, #f1f5f9));
          border: 1px solid var(--paje-color-border, rgba(255,255,255,0.16));
          box-shadow: 0 24px 64px rgba(0, 0, 0, 0.68);
          overflow: hidden;
        }
        .head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 14px 16px 10px;
          border-bottom: 1px solid var(--paje-color-border, rgba(255,255,255,0.1));
        }
        .title-wrap {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }
        .title {
          font-size: 14.5px;
          font-weight: 700;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .badge {
          font-size: 11px;
          padding: 2px 8px;
          border-radius: 999px;
          background: rgba(255,255,255,0.08);
          color: var(--paje-color-text-muted, #94a3b8);
          flex-shrink: 0;
        }
        .close-btn {
          width: 28px;
          height: 28px;
          border-radius: 8px;
          border: 1px solid var(--paje-color-border, rgba(255,255,255,0.14));
          background: transparent;
          color: var(--paje-color-text-muted, #94a3b8);
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0;
        }
        .close-btn:hover {
          background: rgba(255,255,255,0.09);
          color: var(--paje-color-text, #f1f5f9);
        }
        .search-wrap {
          padding: 10px 14px;
          border-bottom: 1px solid var(--paje-color-border, rgba(255,255,255,0.08));
          display: flex;
          align-items: center;
          gap: 8px;
          background: rgba(0,0,0,0.2);
        }
        .search-wrap svg {
          color: var(--paje-color-text-muted, #94a3b8);
          flex-shrink: 0;
        }
        .search {
          flex: 1;
          min-width: 0;
          height: 36px;
          border: 0;
          background: transparent;
          color: inherit;
          font-size: 14px;
          outline: none;
        }
        .search::placeholder {
          color: var(--paje-color-text-muted, #94a3b8);
        }
        .gallery {
          flex: 1;
          overflow-y: auto;
          padding: 12px;
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
          gap: 8px;
          align-content: start;
        }
        .item {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          padding: 10px 11px;
          border-radius: 11px;
          border: 1px solid rgba(255,255,255,0.08);
          background: rgba(255,255,255,0.03);
          color: inherit;
          text-align: left;
          cursor: pointer;
          transition: background .12s ease, border-color .12s ease, transform .1s ease;
          box-sizing: border-box;
        }
        .item:hover, .item.is-focused {
          background: rgba(255,255,255,0.09);
          border-color: rgba(255,255,255,0.22);
          transform: translateY(-1px);
        }
        .item.is-selected {
          background: color-mix(in srgb, var(--paje-color-primary, #3b82f6) 22%, transparent);
          border-color: var(--paje-color-primary, #3b82f6);
        }
        .item:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }
        .ico {
          width: 30px;
          height: 30px;
          border-radius: 7px;
          object-fit: contain;
          flex-shrink: 0;
          background: rgba(255,255,255,0.05);
          padding: 2px;
          box-sizing: border-box;
        }
        .ico-fallback {
          width: 30px;
          height: 30px;
          border-radius: 7px;
          flex-shrink: 0;
          display: grid;
          place-items: center;
          background: rgba(255,255,255,0.08);
          color: var(--paje-color-text-muted, #94a3b8);
          font-size: 12px;
          font-weight: 700;
        }
        .meta {
          min-width: 0;
          flex: 1;
          display: grid;
          gap: 2px;
        }
        .name {
          font-size: 13px;
          font-weight: 600;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .sub {
          font-size: 11px;
          color: var(--paje-color-text-muted, #94a3b8);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .empty {
          grid-column: 1 / -1;
          padding: 32px 16px;
          text-align: center;
          font-size: 13px;
          color: var(--paje-color-text-muted, #94a3b8);
        }
      </style>
      <div class="dialog" role="dialog" aria-modal="true">
        <div class="head">
          <div class="title-wrap">
            <span class="title">Selecionar opção</span>
            <span class="badge">0</span>
          </div>
          <button type="button" class="close-btn" aria-label="Fechar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <div class="search-wrap">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/></svg>
          <input type="search" class="search" placeholder="Pesquisar na galeria…" autocomplete="off" spellcheck="false">
        </div>
        <div class="gallery" role="listbox"></div>
      </div>
    `;

    this._titleEl = this.shadowRoot.querySelector('.title');
    this._badgeEl = this.shadowRoot.querySelector('.badge');
    this._searchEl = this.shadowRoot.querySelector('.search');
    this._listEl = this.shadowRoot.querySelector('.gallery');

    this.addEventListener('pointerdown', (e) => {
      if (e.target === this) this.close();
    });
    this.shadowRoot.querySelector('.close-btn').addEventListener('click', () => this.close());
    this._searchEl.addEventListener('input', () => {
      this._activeIdx = 0;
      this._renderList();
    });
  }

  _inferTitle(selectEl) {
    if (selectEl.dataset.pickerTitle) return selectEl.dataset.pickerTitle;
    if (selectEl.getAttribute('aria-label')) return selectEl.getAttribute('aria-label');
    const id = selectEl.id;
    if (id) {
      const lbl = document.querySelector(`label[for="${CSS.escape(id)}"]`);
      if (lbl) return lbl.textContent.trim();
    }
    const parentLabel = selectEl.closest('label');
    if (parentLabel) {
      const span = parentLabel.querySelector('span');
      if (span) return span.textContent.trim();
    }
    return 'Selecionar opção';
  }

  openFor(selectEl) {
    if (!selectEl) return;
    this._target = selectEl;
    this._items = Array.from(selectEl.options).map((opt, index) => ({
      index,
      value: opt.value,
      label: (opt.textContent || opt.label || opt.value || '').trim(),
      icon: opt.dataset.icon || '',
      sub: opt.dataset.sub || (opt.parentElement?.tagName === 'OPTGROUP' ? opt.parentElement.label : ''),
      disabled: !!opt.disabled,
      selected: opt.selected,
    }));
    this._hasIcons = this._items.some((it) => !!it.icon);
    this._titleEl.textContent = this._inferTitle(selectEl);
    this._searchEl.value = '';
    this._activeIdx = Math.max(0, this._items.findIndex((it) => it.selected));
    this._open = true;
    this.setAttribute('open', '');
    this._renderList();
    document.addEventListener('keydown', this._onKeyDown, true);
    requestAnimationFrame(() => this._searchEl.focus());
  }

  _renderList() {
    const q = (this._searchEl.value || '').trim().toLowerCase();
    this._filtered = q
      ? this._items.filter((it) =>
          it.label.toLowerCase().includes(q) ||
          it.value.toLowerCase().includes(q) ||
          it.sub.toLowerCase().includes(q)
        )
      : this._items;

    this._badgeEl.textContent = `${this._filtered.length} de ${this._items.length}`;
    this._listEl.replaceChildren();

    if (!this._filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'Nenhuma opção encontrada.';
      this._listEl.appendChild(empty);
      return;
    }

    this._activeIdx = Math.max(0, Math.min(this._activeIdx, this._filtered.length - 1));
    const frag = document.createDocumentFragment();
    this._filtered.forEach((it, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'item' + (it.selected ? ' is-selected' : '') + (idx === this._activeIdx ? ' is-focused' : '');
      btn.disabled = it.disabled;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(it.selected));

      if (this._hasIcons) {
        if (it.icon) {
          const img = document.createElement('img');
          img.className = 'ico';
          img.src = it.icon;
          img.alt = '';
          img.onerror = () => { img.style.display = 'none'; };
          btn.appendChild(img);
        } else {
          const fb = document.createElement('span');
          fb.className = 'ico-fallback';
          fb.textContent = (it.label[0] || '?').toUpperCase();
          btn.appendChild(fb);
        }
      }

      const meta = document.createElement('span');
      meta.className = 'meta';
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = it.label;
      meta.appendChild(name);
      if (it.sub) {
        const sub = document.createElement('span');
        sub.className = 'sub';
        sub.textContent = it.sub;
        meta.appendChild(sub);
      }
      btn.appendChild(meta);

      btn.addEventListener('click', () => this._commit(it));
      frag.appendChild(btn);
    });
    this._listEl.appendChild(frag);
  }

  _move(delta) {
    if (!this._filtered.length) return;
    this._activeIdx = (this._activeIdx + delta + this._filtered.length) % this._filtered.length;
    const buttons = this._listEl.querySelectorAll('.item');
    buttons.forEach((b, i) => b.classList.toggle('is-focused', i === this._activeIdx));
    buttons[this._activeIdx]?.scrollIntoView({ block: 'nearest' });
  }

  _commit(item) {
    if (!item || item.disabled || !this._target) return;
    const sel = this._target;
    sel.selectedIndex = item.index;
    sel.value = item.value;
    syncTriggerFor(sel);
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    this.close();
  }

  close() {
    if (!this._open) return;
    this._open = false;
    this.removeAttribute('open');
    document.removeEventListener('keydown', this._onKeyDown, true);
    const trigger = this._target?._triboSelectTrigger;
    this._target = null;
    try { trigger?.focus(); } catch {}
  }
}

if (typeof customElements !== 'undefined' && !customElements.get('tribo-select-modal')) {
  customElements.define('tribo-select-modal', TriboSelectModal);
}

export function getTriboSelectModal() {
  let el = document.querySelector('tribo-select-modal');
  if (!el) {
    el = document.createElement('tribo-select-modal');
    (document.body || document.documentElement).appendChild(el);
  }
  return el;
}

function shouldUpgradeSelect(el) {
  if (!el || el.tagName !== 'SELECT') return false;
  if (el.multiple || el.size > 1) return false;
  if (el.dataset?.nativeSelect === '1') return false;
  return el.dataset?.triboPicker === '1' || el.options.length > THRESHOLD;
}

function syncTriggerFor(selectEl) {
  const btn = selectEl?._triboSelectTrigger;
  if (!btn) return;
  const opt = selectEl.options[selectEl.selectedIndex] || selectEl.options[0];
  const label = opt ? (opt.textContent || opt.label || opt.value || '').trim() : 'Selecionar…';
  const icon = opt?.dataset?.icon || '';
  const left = btn.querySelector('.tribo-select-trigger-left');
  const count = btn.querySelector('.tribo-select-trigger-count');
  btn.disabled = !!selectEl.disabled;
  if (left) {
    left.replaceChildren();
    if (icon) {
      const img = document.createElement('img');
      img.className = 'tribo-select-trigger-ico';
      img.src = icon;
      img.alt = '';
      img.onerror = () => { img.style.display = 'none'; };
      left.appendChild(img);
    }
    const span = document.createElement('span');
    span.className = 'tribo-select-trigger-label';
    span.textContent = label;
    left.appendChild(span);
  }
  if (count) count.textContent = String(selectEl.options.length);
}

function upgradeOrRestoreSelect(selectEl) {
  if (!selectEl || selectEl.tagName !== 'SELECT' || !selectEl.parentNode) return;
  const want = shouldUpgradeSelect(selectEl);
  const existing = selectEl._triboSelectTrigger;

  if (!want) {
    if (existing) {
      existing.remove();
      delete selectEl._triboSelectTrigger;
      selectEl.style.display = selectEl._triboOrigDisplay || '';
    }
    return;
  }

  ensureTriggerStyle();
  if (!existing) {
    selectEl._triboOrigDisplay = selectEl.style.display;
    selectEl.style.display = 'none';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tribo-select-trigger';
    if (selectEl.style.flex) btn.style.flex = selectEl.style.flex;
    if (selectEl.style.width) btn.style.width = selectEl.style.width;
    btn.innerHTML = `
      <span class="tribo-select-trigger-left"></span>
      <span class="tribo-select-trigger-right">
        <span class="tribo-select-trigger-count"></span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
      </span>
    `;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!selectEl.disabled) getTriboSelectModal().openFor(selectEl);
    });
    selectEl.addEventListener('change', () => syncTriggerFor(selectEl));
    selectEl._triboSelectTrigger = btn;
    selectEl.insertAdjacentElement('afterend', btn);
  }
  syncTriggerFor(selectEl);
}

function scanAllSelects(root = document) {
  if (!root?.querySelectorAll) return;
  root.querySelectorAll('select').forEach(upgradeOrRestoreSelect);
}

function installGlobalSelectUpgrader() {
  if (typeof document === 'undefined' || window.__triboSelectInstalled) return;
  window.__triboSelectInstalled = true;

  const start = () => {
    scanAllSelects(document);
    let scheduled = false;
    const scheduleScan = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        scanAllSelects(document);
      });
    };
    const mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.target?.tagName === 'SELECT' || m.target?.tagName === 'OPTGROUP') {
          scheduleScan();
          return;
        }
        for (const n of m.addedNodes) {
          if (n.nodeType === 1 && (n.tagName === 'SELECT' || n.tagName === 'OPTION' || n.querySelector?.('select'))) {
            scheduleScan();
            return;
          }
        }
      }
    });
    mo.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled', 'data-tribo-picker'],
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
}

installGlobalSelectUpgrader();
