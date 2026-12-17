/**
 * Pajé UI — Events
 *
 * O canal ao vivo do sistema: um WebSocket com o backend, que por sua vez
 * mantém uma ligação com cada serviço e reparte o que chega.
 *
 * Por que não falar direto com o ComfyUI: ele identifica clientes por
 * `clientId`, e cada aba aberta viraria um cliente disputando os mesmos
 * eventos. Uma ligação em cima, muitas embaixo — e de quebra o navegador não
 * precisa alcançar 192.168.15.6 por conta própria.
 *
 * Quem quiser ouvir, escuta `paje:evento` no barramento. Ninguém precisa saber
 * que há um socket no meio do caminho.
 */

import { globalEventBus } from './EventBus.js';
import { apiBase, discoverApi, configured } from './Api.js';

/** A espera entre tentativas cresce, mas não vira eternidade. */
const BACKOFF = [1000, 2000, 4000, 8000, 15000];

export class LiveEvents {
  constructor() {
    this.socket = null;
    this.attempts = 0;
    this.wanted = false;
    /** 'desligado' | 'ligando' | 'ligado' */
    this.state = 'desligado';
    this.upstream = {};
  }

  address() {
    const base = apiBase() || window.location.origin;
    return `${base.replace(/^http/, 'ws')}/api/events`;
  }

  setState(state) {
    if (this.state === state) return;
    this.state = state;
    globalEventBus.emit('paje:ao-vivo', { state, upstream: this.upstream });
  }

  async start() {
    if (!configured('events')) return this.setState('não configurado');
    this.wanted = true;
    // Sem saber onde o backend está, não há para onde ligar.
    await discoverApi();
    this.connect();
  }

  connect() {
    if (!this.wanted || this.socket) return;
    this.setState('ligando');

    let socket;
    try {
      socket = new WebSocket(this.address());
    } catch {
      return this.retry();
    }

    this.socket = socket;

    socket.addEventListener('open', () => {
      this.attempts = 0;
      this.setState('ligado');
    });

    socket.addEventListener('message', (event) => {
      let dados;
      try {
        dados = JSON.parse(event.data);
      } catch {
        return;
      }

      if (dados.service === 'paje' && dados.upstream) {
        this.upstream = dados.upstream;
        globalEventBus.emit('paje:ao-vivo', { state: this.state, upstream: this.upstream });
      }

      globalEventBus.emit('paje:evento', dados);
    });

    socket.addEventListener('close', () => {
      this.socket = null;
      this.setState('desligado');
      this.retry();
    });

    // O erro vem sempre seguido do fechamento; quem reconecta é o close.
    socket.addEventListener('error', () => socket.close());
  }

  retry() {
    if (!this.wanted) return;
    const espera = BACKOFF[Math.min(this.attempts, BACKOFF.length - 1)];
    this.attempts += 1;
    setTimeout(() => this.connect(), espera);
  }

  stop() {
    this.wanted = false;
    this.socket?.close();
    this.socket = null;
  }
}

export const live = new LiveEvents();
