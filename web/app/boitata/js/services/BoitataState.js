/**
 * Boitatá — BoitataState
 * Painéis abertos, ajustes de imagem e equalizador, persistidos entre sessões.
 */

import { Store } from '../../../../paje-ui/js/core/Store.js';

const PREFS_KEY = 'boitata_prefs';

const PERSISTED = [
  'playlistOpen', 'panelsOpen', 'activePanel', 'theme',
  'equalizer', 'equalizerOn', 'equalizerPreset', 'adjustments', 'adjustmentsOn', 'deinterlace'
];

/** Bandas do equalizador, em Hz, como no VLC. */
export const EQ_BANDS = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000];

/** Predefinições clássicas; os valores são ganhos em dB por banda. */
export const EQ_PRESETS = {
  'Plano': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Grave forte': [8, 6, 4, 1, 0, -1, -2, -2, -2, -2],
  'Agudo forte': [-3, -2, -1, 0, 1, 3, 5, 6, 6, 6],
  'Voz clara': [-2, -1, 0, 3, 5, 4, 2, 0, -1, -1],
  'Ao vivo': [-2, 0, 2, 3, 3, 3, 2, 1, 1, 0],
  'Cinema': [4, 3, 1, 0, -1, 0, 2, 3, 3, 2]
};

const DEFAULTS = {
  playlistOpen: true,
  panelsOpen: true,
  /** 'info' | 'stats' | 'equalizer' | 'effects' | 'sync' */
  activePanel: 'stats',
  theme: 'dark',

  equalizerOn: false,
  equalizerPreset: 'Plano',
  equalizer: { preamp: 0, bands: [...EQ_PRESETS['Plano']] },

  adjustmentsOn: false,
  /** Ajustes de imagem aplicados ao palco de vídeo. */
  adjustments: { brightness: 100, contrast: 100, saturation: 100, hue: 0, gamma: 100 },
  deinterlace: 'auto'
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

class BoitataStateStore extends Store {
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

  /** Objetos precisam de nova referência para o Proxy do Store notificar. */
  patch(key, partial) {
    return this.set(key, { ...this.state[key], ...partial });
  }

  applyPreset(name) {
    const bands = EQ_PRESETS[name];
    if (!bands) return;

    // As bandas primeiro: quem observa o nome da predefinição já lê os valores novos.
    this.set('equalizer', { ...this.state.equalizer, bands: [...bands] });
    this.set('equalizerPreset', name);
  }

  setBand(index, value) {
    const bands = [...this.state.equalizer.bands];
    bands[index] = value;

    this.set('equalizer', { ...this.state.equalizer, bands });
    this.set('equalizerPreset', 'Personalizado');
  }

  resetAdjustments() {
    this.set('adjustments', { ...DEFAULTS.adjustments });
  }

  persist() {
    const payload = {};
    PERSISTED.forEach(key => { payload[key] = this.state[key]; });
    localStorage.setItem(PREFS_KEY, JSON.stringify(payload));
  }
}

export const boitataState = new BoitataStateStore();
