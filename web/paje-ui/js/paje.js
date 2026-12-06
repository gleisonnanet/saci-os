/**
 * Pajé UI — Main JavaScript Bundle
 * Ponto de entrada unificado para importação do Toolkit de UI do Pajé Linux.
 */

import { EventBus, globalEventBus } from './core/EventBus.js';
import { Store } from './core/Store.js';
import { PajeElement } from './core/PajeElement.js';
import { WindowManager, globalWindowManager } from './core/WindowManager.js';

import { PajeButton } from './components/PajeButton.js';
import { PajeCard } from './components/PajeCard.js';
import { PajeIcon } from './components/PajeIcon.js';
import { PajeWindow } from './components/PajeWindow.js';
import { PajeToast } from './components/PajeToast.js';
import { PajeDialog } from './components/PajeDialog.js';

// Namespace Global Pajé
export const Paje = {
  version: '1.0.0',
  events: globalEventBus,
  windowManager: globalWindowManager,
  toast: PajeToast.show,
  confirm: PajeDialog.confirm,

  // Factory de troca de temas
  setTheme(themeName) {
    document.documentElement.setAttribute('data-theme', themeName);
    globalEventBus.emit('theme:change', themeName);
  },

  EventBus,
  Store,
  PajeElement,
  WindowManager
};

if (typeof window !== 'undefined') {
  window.Paje = Paje;
}

export default Paje;
