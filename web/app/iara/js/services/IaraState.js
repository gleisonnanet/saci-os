/**
 * Iara — IaraState
 * Parâmetros de geração, ajustes de imagem e preferências da janela.
 */

import { Store } from '../../../../paje-ui/js/core/Store.js';
import { DEFAULTS } from './Workflows.js';

const PREFS_KEY = 'iara_prefs';
const PERSISTED = ['settings', 'theme', 'galleryOpen', 'panelTab'];

/** Ajustes aplicados ao que está no palco. Neutros = sem efeito. */
export const NEUTRAL_ADJUSTMENTS = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  blur: 0,
  sepia: 0,
  invert: 0
};

const INITIAL = {
  settings: { ...DEFAULTS },
  adjustments: { ...NEUTRAL_ADJUSTMENTS },
  /** 'gerar' | 'ajustes' */
  panelTab: 'gerar',
  galleryOpen: true,
  theme: 'dark',
  /** 'ocioso' | 'enfileirando' | 'gerando' | 'erro' */
  status: 'ocioso',
  statusDetail: ''
};

function loadPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    const merged = { ...INITIAL };
    PERSISTED.forEach(key => {
      if (saved[key] !== undefined) merged[key] = saved[key];
    });
    // Parâmetros novos precisam existir mesmo em preferências antigas.
    merged.settings = { ...DEFAULTS, ...merged.settings };
    return merged;
  } catch {
    return { ...INITIAL };
  }
}

class IaraStateStore extends Store {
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

  /** Objetos exigem nova referência para o Proxy notificar. */
  patch(key, partial) {
    return this.set(key, { ...this.state[key], ...partial });
  }

  resetAdjustments() {
    this.set('adjustments', { ...NEUTRAL_ADJUSTMENTS });
  }

  get hasAdjustments() {
    return Object.entries(this.state.adjustments)
      .some(([key, value]) => value !== NEUTRAL_ADJUSTMENTS[key]);
  }

  persist() {
    const payload = {};
    PERSISTED.forEach(key => { payload[key] = this.state[key]; });
    localStorage.setItem(PREFS_KEY, JSON.stringify(payload));
  }
}

export const iaraState = new IaraStateStore();
