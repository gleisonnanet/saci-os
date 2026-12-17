/**
 * TriboColorPicker — Seletor de cor inline do Tribo OS.
 *
 * Intercepta globalmente qualquer `<input type="color">` (em fase de captura)
 * para abrir um popover compacto integrado ao tema do sistema, evitando que o
 * Firefox em X11/kiosk abra o diálogo GTK nativo em tela cheia.
 */

const SWATCHES = [
  '#e67e22', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e', '#10b981', '#14b8a6',
  '#06b6d4', '#0ea5e9', '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#d946ef', '#ec4899',
  '#f43f5e', '#ef4444', '#ffffff', '#e2e8f0', '#94a3b8', '#475569', '#1e293b', '#0b0e14',
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function normalizeHex(raw, fallback = '#3b82f6') {
  const s = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
  }
  return fallback;
}

function hexToHsv(hex) {
  const h = normalizeHex(hex);
  const r = parseInt(h.slice(1, 3), 16) / 255;
  const g = parseInt(h.slice(3, 5), 16) / 255;
  const b = parseInt(h.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let hue = 0;
  if (d !== 0) {
    if (max === r) hue = ((g - b) / d) % 6;
    else if (max === g) hue = (b - r) / d + 2;
    else hue = (r - g) / d + 4;
    hue = Math.round(hue * 60);
    if (hue < 0) hue += 360;
  }
  const sat = max === 0 ? 0 : d / max;
  return { h: hue, s: sat, v: max };
}

function hsvToHex(h, s, v) {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (n) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

class TriboColorPicker extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._target = null;
    this._hsv = { h: 217, s: 0.76, v: 0.96 };
    this._open = false;
    this._draggingSV = false;
    this._onDocPointerDown = (e) => {
      if (!this._open) return;
      const path = e.composedPath ? e.composedPath() : [];
      if (path.includes(this) || path.includes(this._target)) return;
      this.close(true);
    };
    this._onKeyDown = (e) => {
      if (!this._open) return;
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        this.close(true);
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
          z-index: 2147483000;
          pointer-events: none;
          display: none;
          font-family: var(--paje-font-sans, system-ui, -apple-system, sans-serif);
        }
        :host([open]) { display: block; }
        .pop {
          position: fixed;
          width: 264px;
          padding: 12px;
          border-radius: 14px;
          background: var(--paje-surface-elevated, #151923);
          color: var(--paje-text, #f1f5f9);
          border: 1px solid var(--paje-border-strong, rgba(255,255,255,0.16));
          box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
          pointer-events: auto;
          display: flex;
          flex-direction: column;
          gap: 10px;
          user-select: none;
          box-sizing: border-box;
        }
        .head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 12px;
          font-weight: 600;
          color: var(--paje-text, #f1f5f9);
        }
        .close-btn {
          width: 22px;
          height: 22px;
          border-radius: 6px;
          border: 1px solid var(--paje-border, rgba(255,255,255,0.12));
          background: transparent;
          color: var(--paje-text-muted, #94a3b8);
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0;
        }
        .close-btn:hover {
          background: rgba(255,255,255,0.08);
          color: var(--paje-text, #f1f5f9);
        }
        .sv-box {
          position: relative;
          width: 100%;
          height: 132px;
          border-radius: 10px;
          overflow: hidden;
          cursor: crosshair;
          border: 1px solid rgba(255,255,255,0.12);
        }
        .sv-white {
          position: absolute;
          inset: 0;
          background: linear-gradient(to right, #fff, rgba(255,255,255,0));
        }
        .sv-black {
          position: absolute;
          inset: 0;
          background: linear-gradient(to top, #000, rgba(0,0,0,0));
        }
        .sv-cursor {
          position: absolute;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          border: 2px solid #fff;
          box-shadow: 0 0 0 1.5px rgba(0,0,0,0.65);
          transform: translate(-50%, -50%);
          pointer-events: none;
        }
        .hue-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .hue-slider {
          -webkit-appearance: none;
          appearance: none;
          width: 100%;
          height: 12px;
          border-radius: 999px;
          background: linear-gradient(to right,
            #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%,
            #0000ff 67%, #ff00ff 83%, #ff0000 100%);
          outline: none;
          cursor: pointer;
          margin: 0;
        }
        .hue-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #fff;
          border: 2px solid rgba(0,0,0,0.45);
          cursor: pointer;
        }
        .hue-slider::-moz-range-thumb {
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #fff;
          border: 2px solid rgba(0,0,0,0.45);
          cursor: pointer;
        }
        .hex-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .preview {
          width: 30px;
          height: 30px;
          border-radius: 8px;
          border: 1px solid rgba(255,255,255,0.2);
          flex-shrink: 0;
        }
        .hex-input {
          flex: 1;
          min-width: 0;
          height: 30px;
          padding: 0 8px;
          border-radius: 8px;
          border: 1px solid var(--paje-border, rgba(255,255,255,0.14));
          background: var(--paje-bg, #0d1017);
          color: var(--paje-text, #f1f5f9);
          font-family: ui-monospace, monospace;
          font-size: 12px;
          outline: none;
          box-sizing: border-box;
        }
        .hex-input:focus {
          border-color: var(--paje-accent, #3b82f6);
        }
        .ok-btn {
          height: 30px;
          padding: 0 10px;
          border-radius: 8px;
          border: 0;
          background: var(--paje-accent, #3b82f6);
          color: #fff;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
        }
        .swatches {
          display: grid;
          grid-template-columns: repeat(8, 1fr);
          gap: 5px;
        }
        .sw {
          width: 100%;
          aspect-ratio: 1;
          border-radius: 6px;
          border: 1px solid rgba(255,255,255,0.18);
          cursor: pointer;
          padding: 0;
          transition: transform 0.1s ease;
        }
        .sw:hover { transform: scale(1.12); }
      </style>
      <div class="pop" role="dialog" aria-label="Selecionar cor">
        <div class="head">
          <span>Selecionar cor</span>
          <button type="button" class="close-btn" aria-label="Fechar">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <div class="sv-box">
          <div class="sv-white"></div>
          <div class="sv-black"></div>
          <div class="sv-cursor"></div>
        </div>
        <div class="hue-row">
          <input type="range" class="hue-slider" min="0" max="359" value="217" aria-label="Matiz">
        </div>
        <div class="swatches"></div>
        <div class="hex-row">
          <span class="preview"></span>
          <input type="text" class="hex-input" maxlength="7" spellcheck="false" aria-label="Código hexadecimal">
          <button type="button" class="ok-btn">OK</button>
        </div>
      </div>
    `;

    this._pop = this.shadowRoot.querySelector('.pop');
    this._svBox = this.shadowRoot.querySelector('.sv-box');
    this._svCursor = this.shadowRoot.querySelector('.sv-cursor');
    this._hueSlider = this.shadowRoot.querySelector('.hue-slider');
    this._preview = this.shadowRoot.querySelector('.preview');
    this._hexInput = this.shadowRoot.querySelector('.hex-input');
    this._swatchesEl = this.shadowRoot.querySelector('.swatches');

    SWATCHES.forEach((hex) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sw';
      btn.style.background = hex;
      btn.title = hex;
      btn.addEventListener('click', () => {
        this._hsv = hexToHsv(hex);
        this._syncUI(true);
      });
      this._swatchesEl.appendChild(btn);
    });

    const updateSV = (clientX, clientY) => {
      const rect = this._svBox.getBoundingClientRect();
      const s = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      const v = clamp(1 - (clientY - rect.top) / Math.max(1, rect.height), 0, 1);
      this._hsv.s = s;
      this._hsv.v = v;
      this._syncUI(true);
    };

    this._svBox.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this._draggingSV = true;
      try { this._svBox.setPointerCapture(e.pointerId); } catch {}
      updateSV(e.clientX, e.clientY);
    });
    this._svBox.addEventListener('pointermove', (e) => {
      if (!this._draggingSV) return;
      updateSV(e.clientX, e.clientY);
    });
    this._svBox.addEventListener('pointerup', () => { this._draggingSV = false; });
    this._svBox.addEventListener('pointercancel', () => { this._draggingSV = false; });

    this._hueSlider.addEventListener('input', () => {
      this._hsv.h = Number(this._hueSlider.value) || 0;
      this._syncUI(true);
    });

    this._hexInput.addEventListener('input', () => {
      const val = this._hexInput.value.trim();
      if (/^#[0-9a-fA-F]{6}$/.test(val)) {
        this._hsv = hexToHsv(val);
        this._syncUI(true, false);
      }
    });

    this.shadowRoot.querySelector('.close-btn').addEventListener('click', () => this.close(true));
    this.shadowRoot.querySelector('.ok-btn').addEventListener('click', () => this.close(true));
  }

  _syncUI(emitInput, updateHexText = true) {
    const hex = hsvToHex(this._hsv.h, this._hsv.s, this._hsv.v);
    this._svBox.style.background = `hsl(${this._hsv.h}, 100%, 50%)`;
    this._svCursor.style.left = `${this._hsv.s * 100}%`;
    this._svCursor.style.top = `${(1 - this._hsv.v) * 100}%`;
    this._hueSlider.value = String(Math.round(this._hsv.h));
    this._preview.style.background = hex;
    if (updateHexText) this._hexInput.value = hex;

    if (emitInput && this._target) {
      if (this._target.value !== hex) {
        this._target.value = hex;
        this._target.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  }

  openFor(inputEl) {
    if (!inputEl) return;
    this._target = inputEl;
    this._hsv = hexToHsv(inputEl.value || '#3b82f6');
    this._open = true;
    this.setAttribute('open', '');
    this._syncUI(false);

    const rect = inputEl.getBoundingClientRect();
    const popW = 264;
    const popH = 315;
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    let left = rect.left;
    let top = rect.bottom + 8;
    if (left + popW > vw - 12) left = Math.max(12, vw - popW - 12);
    if (top + popH > vh - 12) top = Math.max(12, rect.top - popH - 8);
    this._pop.style.left = `${Math.round(left)}px`;
    this._pop.style.top = `${Math.round(top)}px`;

    document.addEventListener('pointerdown', this._onDocPointerDown, true);
    document.addEventListener('keydown', this._onKeyDown, true);
  }

  close(emitChange = false) {
    if (!this._open) return;
    this._open = false;
    this.removeAttribute('open');
    document.removeEventListener('pointerdown', this._onDocPointerDown, true);
    document.removeEventListener('keydown', this._onKeyDown, true);
    if (emitChange && this._target) {
      this._target.dispatchEvent(new Event('change', { bubbles: true }));
    }
    this._target = null;
  }
}

if (typeof customElements !== 'undefined' && !customElements.get('tribo-color-picker')) {
  customElements.define('tribo-color-picker', TriboColorPicker);
}

export function getTriboColorPicker() {
  let el = document.querySelector('tribo-color-picker');
  if (!el) {
    el = document.createElement('tribo-color-picker');
    (document.body || document.documentElement).appendChild(el);
  }
  return el;
}

function installGlobalColorInterceptor() {
  if (typeof document === 'undefined' || window.__triboColorPickerInstalled) return;
  window.__triboColorPickerInstalled = true;
  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!target || target.tagName !== 'INPUT' || target.type !== 'color') return;
    if (target.dataset && target.dataset.nativeColor === '1') return;
    if (target.disabled || target.readOnly) return;
    e.preventDefault();
    e.stopPropagation();
    getTriboColorPicker().openFor(target);
  }, true);
}

installGlobalColorInterceptor();
