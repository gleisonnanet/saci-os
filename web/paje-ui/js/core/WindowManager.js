/**
 * Pajé UI — WindowManager
 * Gerenciador do sistema de janelas desktop para controlar foco, ordenação z-index e ciclos de vida de <paje-window>.
 */

export class WindowManager {
  constructor() {
    /** @type {Set<HTMLElement>} */
    this.windows = new Set();
    this.baseZIndex = 500;
    this.activeWindow = null;
  }

  /**
   * Registra uma nova janela no gerenciador.
   * @param {HTMLElement} windowElement 
   */
  register(windowElement) {
    this.windows.add(windowElement);
    this.focus(windowElement);
  }

  /**
   * Remove uma janela do gerenciador.
   * @param {HTMLElement} windowElement 
   */
  unregister(windowElement) {
    this.windows.delete(windowElement);
    if (this.activeWindow === windowElement) {
      this.activeWindow = null;
      // Foca na janela anterior mais alta se existir
      const remaining = Array.from(this.windows);
      if (remaining.length > 0) {
        this.focus(remaining[remaining.length - 1]);
      }
    }
  }

  /**
   * Coloca a janela em foco, elevando seu z-index sobre as demais.
   * @param {HTMLElement} windowElement 
   */
  focus(windowElement) {
    if (!this.windows.has(windowElement)) {
      this.register(windowElement);
    }

    let maxZ = this.baseZIndex;
    this.windows.forEach(win => {
      const z = parseInt(win.style.zIndex || this.baseZIndex, 10);
      if (z > maxZ) maxZ = z;
      win.classList.remove('is-focused');
    });

    windowElement.style.zIndex = String(maxZ + 1);
    windowElement.classList.add('is-focused');
    this.activeWindow = windowElement;
  }
}

export const globalWindowManager = new WindowManager();
