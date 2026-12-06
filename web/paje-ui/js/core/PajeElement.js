/**
 * Pajé UI — PajeElement Base Class
 * Classe base abstrata para Web Components do Pajé Linux.
 * Garante encapsulamento, renderização limpa e vinculação segura de eventos sem atributos inline.
 */

export class PajeElement extends HTMLElement {
  constructor() {
    super();
    /** @type {Map<string, Function>} Store para remoção limpa de eventos */
    this._eventDisposers = [];
  }

  connectedCallback() {
    this.render();
    this.setupEvents();
  }

  disconnectedCallback() {
    this._cleanEvents();
  }

  /**
   * Método abstrato de renderização a ser sobrescrito pelos componentes.
   */
  render() {
    // Sobrescrever na subclasse
  }

  /**
   * Método abstrato de configuração de eventos a ser sobrescrito.
   */
  setupEvents() {
    // Sobrescrever na subclasse
  }

  /**
   * Helper seguro para adicionar ouvintes de eventos programmaticamente sem poluir o HTML com onclick.
   * @param {Element|Window|Document} target 
   * @param {string} type 
   * @param {EventListener} listener 
   * @param {boolean|AddEventListenerOptions} [options] 
   */
  listen(target, type, listener, options) {
    if (!target) return;
    target.addEventListener(type, listener, options);
    this._eventDisposers.push(() => {
      target.removeEventListener(type, listener, options);
    });
  }

  _cleanEvents() {
    this._eventDisposers.forEach(dispose => dispose());
    this._eventDisposers = [];
  }

  /**
   * Helper para emitir CustomEvents a partir do Web Component.
   * @param {string} name 
   * @param {any} [detail] 
   */
  dispatchCustomEvent(name, detail = {}) {
    this.dispatchEvent(
      new CustomEvent(name, {
        bubbles: true,
        composed: true,
        detail
      })
    );
  }
}
