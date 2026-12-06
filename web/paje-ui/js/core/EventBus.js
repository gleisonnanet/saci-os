/**
 * Pajé UI — EventBus
 * Barramento de eventos global desacoplado (Pub/Sub) para comunicação entre componentes e microsserviços.
 */

export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();
  }

  /**
   * Inscreve um ouvinte para um determinado evento.
   * @param {string} event 
   * @param {Function} callback 
   * @returns {Function} Função para desinscrever
   */
  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);

    return () => this.off(event, callback);
  }

  /**
   * Remove um ouvinte de evento.
   * @param {string} event 
   * @param {Function} callback 
   */
  off(event, callback) {
    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.delete(callback);
      if (eventListeners.size === 0) {
        this.listeners.delete(event);
      }
    }
  }

  /**
   * Dispara um evento transmitindo dados para todos os ouvintes registrados.
   * @param {string} event 
   * @param {any} [data] 
   */
  emit(event, data) {
    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.forEach(callback => {
        try {
          callback(data);
        } catch (err) {
          console.error(`[Pajé EventBus] Erro ao executar ouvinte do evento "${event}":`, err);
        }
      });
    }
  }
}

export const globalEventBus = new EventBus();
