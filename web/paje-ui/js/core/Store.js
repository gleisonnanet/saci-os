/**
 * Pajé UI — Reactive Store
 * Gerenciador de estado reativo leve para componentes e microsserviços.
 */

import { EventBus } from './EventBus.js';

export class Store {
  /**
   * @param {Object} initialState 
   */
  constructor(initialState = {}) {
    this.events = new EventBus();
    
    this.state = new Proxy(initialState, {
      set: (target, key, value) => {
        const oldValue = target[key];
        target[key] = value;
        if (oldValue !== value) {
          this.events.emit('change', { key, value, oldValue, state: this.state });
          this.events.emit(`change:${String(key)}`, { value, oldValue });
        }
        return true;
      }
    });
  }

  /**
   * Obtém o estado atual.
   */
  get data() {
    return this.state;
  }

  /**
   * Inscreve para alterações de estado.
   * @param {string|Function} keyOrCallback 
   * @param {Function} [callback] 
   */
  subscribe(keyOrCallback, callback) {
    if (typeof keyOrCallback === 'function') {
      return this.events.on('change', keyOrCallback);
    }
    return this.events.on(`change:${keyOrCallback}`, callback);
  }
}
