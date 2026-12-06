/**
 * Pajé Desktop — DesktopState
 * Modo de exibição e preferências da sessão.
 */

import { Store } from '../../../../paje-ui/js/core/Store.js';

const PREFS_KEY = 'paje_desktop_prefs';
const PERSISTED = ['mode', 'wallpaper', 'theme'];

export const WALLPAPERS = [
  { id: 'saci', label: 'Saci OS', file: 'wallpaper.png' },
  { id: 'tribal', label: 'Tribal escuro', file: 'paje_dark_tribal.png' },
  { id: 'floresta', label: 'Cyber floresta', file: 'cyber_forest.png' },
  { id: 'matriz', label: 'Matriz amazônica', file: 'amazon_matrix.png' },
  { id: 'constelacao', label: 'Constelação', file: 'shamanic_constellation.png' },
  { id: 'padrao', label: 'Padrão', file: 'paje_default.png' }
];

const DEFAULTS = {
  /** 'desktop' | 'futurista' */
  mode: 'desktop',
  wallpaper: 'saci',
  theme: 'dark',
  launcherOpen: false,
  settingsOpen: false,
  /** Categoria selecionada no anel do modo futurista. */
  ring: null
};

function loadPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    const merged = { ...DEFAULTS };
    PERSISTED.forEach(key => {
      if (saved[key] !== undefined) merged[key] = saved[key];
    });
    return merged;
  } catch {
    return { ...DEFAULTS };
  }
}

class DesktopStateStore extends Store {
  constructor() {
    super(loadPrefs());
    this.subscribe(() => this.persist());
  }

  get(key) {
    return this.state[key];
  }

  set(key, value) {
    this.state[key] = value;
    return value;
  }

  toggle(key) {
    return this.set(key, !this.state[key]);
  }

  toggleMode() {
    return this.set('mode', this.state.mode === 'desktop' ? 'futurista' : 'desktop');
  }

  get wallpaperUrl() {
    const chosen = WALLPAPERS.find(item => item.id === this.state.wallpaper) || WALLPAPERS[0];
    if (chosen.id === "saci") return new URL("/desktop/wallpaper.png", document.baseURI).href;
    const path = `../../paje-branding/output/wallpapers/master/${chosen.file}`;

    // A URL sai daqui absoluta de propósito. Ela viaja dentro de uma variável
    // CSS, e um caminho relativo numa variável é resolvido contra a folha de
    // estilo que a consome — não contra esta página. Como quem a consome é
    // css/desktop.css, o `../` cairia uma pasta acima do lugar certo.
    return new URL(path, document.baseURI).href;
  }

  persist() {
    const payload = {};
    PERSISTED.forEach(key => { payload[key] = this.state[key]; });
    localStorage.setItem(PREFS_KEY, JSON.stringify(payload));
  }
}

export const desktopState = new DesktopStateStore();
