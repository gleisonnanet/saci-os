/**
 * Pajé Desktop — <paje-panel>
 * A barra inferior do modo desktop: lançador, tarefas e bandeja.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml } from '../../../../paje-ui/js/core/format.js';
import { windows } from '../services/WindowManager.js';
import { monitor } from '../services/SystemMonitor.js';
import { desktopState } from '../services/DesktopState.js';

export class PajePanel extends PajeElement {
  render() {
    this.innerHTML = `
      <div class="paje-panel">
        <button type="button" class="paje-start" id="paje-start" title="Aplicações (Super)">
          <img src="/marca/logo.png" alt="" class="paje-start-mark" />
          <span>Pajé</span>
        </button>

        <div class="paje-tasks" id="paje-tasks"></div>

        <div class="paje-tray">
          <button type="button" class="paje-tray-btn" id="paje-mode" title="Modo futurista (F12)">
            <paje-symbol name="album" size="15"></paje-symbol>
            <span>HUD</span>
          </button>

          <div class="paje-tray-meters" id="paje-tray-meters" title="Uso da máquina">
            <span class="paje-meter"><i id="paje-meter-cpu"></i></span>
            <span class="paje-meter"><i id="paje-meter-ram"></i></span>
          </div>

          <button type="button" class="paje-tray-btn" id="paje-settings-btn" title="Administração do sistema (Ctrl+,)">
            <paje-symbol name="config" size="15"></paje-symbol>
          </button>

          <button type="button" class="paje-tray-btn" id="paje-show-desktop" title="Mostrar a área de trabalho">
            <paje-symbol name="collapse" size="15"></paje-symbol>
          </button>

          <div class="paje-clock" id="paje-clock">
            <strong id="paje-time">--:--</strong>
            <span id="paje-date">—</span>
          </div>
        </div>
      </div>
    `;
  }

  syncTasks() {
    const host = this.querySelector('#paje-tasks');
    if (!host) return;

    host.innerHTML = windows.windows.map(win => `
      <button type="button" class="paje-task ${win.id === windows.activeId && !win.minimized ? 'is-active' : ''}
                     ${win.minimized ? 'is-minimized' : ''}"
              data-task="${win.id}" style="--accent: ${win.accent}" title="${escapeHtml(win.title)}">
        <paje-symbol name="${win.icon}" size="14"></paje-symbol>
        <span>${escapeHtml(win.title)}</span>
      </button>
    `).join('');

    host.querySelectorAll('[data-task]').forEach(button => {
      button.addEventListener('click', () => windows.toggleMinimize(button.dataset.task));
    });
  }

  syncClock() {
    const now = new Date();
    const time = this.querySelector('#paje-time');
    const date = this.querySelector('#paje-date');

    if (time) time.textContent = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    if (date) {
      date.textContent = now.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' });
    }
  }

  syncMeters() {
    if (!monitor.snapshot) return;

    const cpu = this.querySelector('#paje-meter-cpu');
    const ram = this.querySelector('#paje-meter-ram');
    if (cpu) cpu.style.height = `${Math.max(4, monitor.snapshot.cpu.percent)}%`;
    if (ram) ram.style.height = `${Math.max(4, monitor.snapshot.memory.percent)}%`;

    const meters = this.querySelector('#paje-tray-meters');
    if (meters) {
      meters.title = `CPU ${monitor.snapshot.cpu.percent.toFixed(0)}% · `
        + `RAM ${monitor.snapshot.memory.percent.toFixed(0)}%`;
    }
  }

  setupEvents() {
    this.listen(this.querySelector('#paje-start'), 'click', (event) => {
      event.stopPropagation();
      desktopState.toggle('launcherOpen');
    });

    this.listen(this.querySelector('#paje-mode'), 'click', () => desktopState.toggleMode());
    this.listen(this.querySelector('#paje-show-desktop'), 'click', () => windows.minimizeAll());
    this.listen(this.querySelector('#paje-settings-btn'), 'click', () => desktopState.toggle('settingsOpen'));

    globalEventBus.on('paje:windows', () => this.syncTasks());
    globalEventBus.on('paje:system', () => this.syncMeters());

    desktopState.subscribe('launcherOpen', ({ value }) => {
      this.querySelector('#paje-start')?.classList.toggle('is-open', value);
    });

    this.syncTasks();
    this.syncClock();
    setInterval(() => this.syncClock(), 20000);
  }
}

if (!customElements.get('paje-panel')) {
  customElements.define('paje-panel', PajePanel);
}
