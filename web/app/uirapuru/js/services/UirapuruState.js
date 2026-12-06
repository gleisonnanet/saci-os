/**
 * Uirapuru — UirapuruState
 * Rota da tela e preferências de interface, persistidas entre sessões.
 */

import { Store } from '../../../../paje-ui/js/core/Store.js';

const PREFS_KEY = 'uirapuru_prefs';

const PERSISTED = ['nowPlayingOpen', 'sidebarOpen', 'theme', 'libraryLayout', 'volume', 'shuffle', 'repeat'];

const DEFAULTS = {
  /** { name: 'home'|'search'|'library'|'album'|'playlist'|'artist'|'liked', id?: string } */
  route: { name: 'home' },
  query: '',
  nowPlayingOpen: true,
  sidebarOpen: true,
  /** 'grid' | 'list' */
  libraryLayout: 'grid',
  theme: 'dark',
  volume: 0.8,
  shuffle: false,
  repeat: 'off'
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

class UirapuruStateStore extends Store {
  constructor() {
    super(loadPrefs());
    this.subscribe(() => this.persist());
    /** Histórico de rotas, para o botão de voltar da barra de título. */
    this.history = [];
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

  /** Navega guardando a rota anterior. */
  go(name, id = null) {
    const next = { name, id };
    const current = this.state.route;
    if (current.name === name && current.id === id) return;

    this.history.push(current);
    // O Proxy do Store só dispara quando a referência muda.
    this.set('route', next);
  }

  back() {
    const previous = this.history.pop();
    if (previous) this.set('route', previous);
  }

  get canGoBack() {
    return this.history.length > 0;
  }

  persist() {
    const payload = {};
    PERSISTED.forEach(key => { payload[key] = this.state[key]; });
    localStorage.setItem(PREFS_KEY, JSON.stringify(payload));
  }
}

export const uirapuruState = new UirapuruStateStore();
