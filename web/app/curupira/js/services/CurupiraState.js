/**
 * Curupira — CurupiraState
 * Preferências da janela do navegador.
 */

import { Store } from '../../../../paje-ui/js/core/Store.js';

const PREFS_KEY = 'curupira_prefs';
const PERSISTED = ['theme', 'bookmarksBar'];

const DEFAULTS = {
  theme: 'dark',
  bookmarksBar: true,
  findOpen: false,
  /** null | 'info' — painel lateral de informações da página. */
  panel: null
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

class CurupiraStateStore extends Store {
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

  persist() {
    const payload = {};
    PERSISTED.forEach(key => { payload[key] = this.state[key]; });
    localStorage.setItem(PREFS_KEY, JSON.stringify(payload));
  }
}

export const curupiraState = new CurupiraStateStore();
