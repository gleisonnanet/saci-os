/**
 * Pajé Desktop — SystemMonitor
 *
 * Telemetria real da máquina, vinda de `/api/system` (psutil no backend). O
 * navegador não enxerga CPU, memória nem rede sozinho — um HUD com números
 * inventados seria só enfeite, então tudo aqui vem medido.
 *
 * Também acompanha a fila do ComfyUI, que é o que alimenta a coluna de
 * "processando" do HUD.
 */

import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { apiFetch } from '../../../../paje-ui/js/core/Api.js';

const TICK_MS = 1500;
/** Quantas leituras os gráficos guardam. */
const HISTORY = 60;

export class SystemMonitor {
  constructor() {
    this.online = false;
    this.snapshot = null;
    this.processes = [];
    this.queue = { running: 0, pending: 0, items: [] };

    /** Séries temporais para os gráficos do HUD. */
    this.history = {
      cpu: new Array(HISTORY).fill(0),
      memory: new Array(HISTORY).fill(0),
      netRecv: new Array(HISTORY).fill(0),
      netSent: new Array(HISTORY).fill(0),
      disk: new Array(HISTORY).fill(0),
      tasks: new Array(HISTORY).fill(0)
    };

    this.timer = null;
    this.ticks = 0;
  }

  start() {
    if (this.timer) return;
    this.tick();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick() {
    this.ticks += 1;

    try {
      const response = await apiFetch('/api/system');
      if (!response.ok) throw new Error(String(response.status));

      this.snapshot = await response.json();
      this.online = true;
      this.push();
    } catch {
      this.online = false;
    }

    // Processos e fila mudam devagar: a cada quatro leituras basta.
    if (this.ticks % 4 === 1) {
      await Promise.all([this.readProcesses(), this.readQueue()]);
    }

    globalEventBus.emit('paje:system', { monitor: this });
  }

  push() {
    const { cpu, memory, network, disk } = this.snapshot;
    const shift = (series, value) => {
      series.push(value);
      if (series.length > HISTORY) series.shift();
    };

    shift(this.history.cpu, cpu.percent);
    shift(this.history.memory, memory.percent);
    shift(this.history.netRecv, network.recv);
    shift(this.history.netSent, network.sent);
    shift(this.history.disk, disk.percent);
    shift(this.history.tasks, this.snapshot.processes);
  }

  async readProcesses() {
    try {
      const response = await apiFetch('/api/system/processes?limit=10');
      this.processes = (await response.json()).processes || [];
    } catch {
      this.processes = [];
    }
  }

  /** A fila do ComfyUI: o que o sistema está processando agora. */
  async readQueue() {
    try {
      const data = await (await apiFetch('/api/comfy/queue')).json();
      const running = data.queue_running || [];
      const pending = data.queue_pending || [];

      this.queue = {
        running: running.length,
        pending: pending.length,
        items: [...running, ...pending].slice(0, 6).map(entry => ({
          id: String(entry[1] || '').slice(0, 8),
          state: running.includes(entry) ? 'processando' : 'na fila'
        }))
      };
    } catch {
      this.queue = { running: 0, pending: 0, items: [] };
    }
  }

  /** Pico da série, para escalar os gráficos de rede. */
  peak(series) {
    return Math.max(1, ...this.history[series]);
  }
}

export const monitor = new SystemMonitor();
