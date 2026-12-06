/**
 * Pajé Desktop — <paje-settings>
 *
 * O painel de administração do sistema.
 *
 * Existe por um motivo prático: quando o Ollama muda de endereço, ou o backend
 * sobe noutra porta, a resposta não pode ser um 404 no console e uma tarde de
 * caça ao arquivo certo. Aqui se vê onde cada serviço está, se ele responde e
 * o que fazer a respeito — e a escolha fica guardada em `backend/settings.json`,
 * do lado de quem realmente fala com esses serviços.
 *
 * O que é do navegador (tema, papel de parede, modelo do agente) fica no
 * navegador; o que é do backend (ComfyUI, Ollama) vai para o backend. A
 * divisão não é estética: um ajuste guardado no lugar errado é um ajuste que
 * some quando se troca de máquina.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { PajeToast } from '../../../../paje-ui/js/components/PajeToast.js';
import { escapeHtml } from '../../../../paje-ui/js/core/format.js';
import {
  apiBase, readSettings, writeSettings, readHealth, useApiBase, rediscoverApi
} from '../../../../paje-ui/js/core/Api.js';
import { desktopState, WALLPAPERS } from '../services/DesktopState.js';
import { agent } from '../services/Agent.js';

const THEMES = [
  { id: 'dark', label: 'Escuro' },
  { id: 'light', label: 'Claro' },
  { id: 'high-contrast', label: 'Alto contraste' }
];

export class PajeSettings extends PajeElement {
  render() {
    this.innerHTML = `
      <div class="paje-settings-veil" data-veil></div>

      <section class="paje-settings" role="dialog" aria-label="Administração do sistema">
        <header class="paje-settings-head">
          <paje-symbol name="config" size="16"></paje-symbol>
          <h2>Administração do sistema</h2>
          <button type="button" class="paje-icon-btn" data-close title="Fechar (Esc)">
            <paje-symbol name="close" size="15"></paje-symbol>
          </button>
        </header>

        <div class="paje-settings-body">
          <fieldset class="paje-settings-group">
            <legend>Tela</legend>
            <label class="paje-field"><span>Resolução</span><select data-resolution></select></label>
            <div class="paje-field-actions">
              <button class="paje-hud-btn" data-test-resolution>Testar resolução</button>
              <button class="paje-hud-btn" data-keep-resolution hidden>Manter resolução</button>
              <span class="paje-field-note" role="status" data-resolution-status></span>
            </div>
          </fieldset>
          <!-- ------------------------------ serviços ------------------------------ -->
          <fieldset class="paje-settings-group">
            <legend>Serviços</legend>

            <label class="paje-field">
              <span>Backend</span>
              <input type="text" data-backend placeholder="http://localhost:8000" />
              <button type="button" class="paje-hud-btn" data-use-backend>usar</button>
            </label>
            <p class="paje-field-note" data-backend-note></p>

            <label class="paje-field">
              <span>Ollama</span>
              <input type="text" data-ollama placeholder="http://192.168.15.6:11434" />
              <span class="paje-field-dot" data-dot-ollama></span>
            </label>

            <label class="paje-field">
              <span>ComfyUI</span>
              <input type="text" data-comfyui placeholder="http://192.168.15.6:8188" />
              <span class="paje-field-dot" data-dot-comfyui></span>
            </label>

            <div class="paje-field-actions">
              <button type="button" class="paje-hud-btn" data-save>guardar e testar</button>
              <button type="button" class="paje-hud-btn" data-recheck>testar de novo</button>
              <span class="paje-field-note" data-services-note></span>
            </div>
          </fieldset>

          <!-- ------------------------------- agente ------------------------------- -->
          <fieldset class="paje-settings-group">
            <legend>Agente</legend>

            <label class="paje-field">
              <span>Modelo</span>
              <select data-model></select>
            </label>

            <label class="paje-field">
              <span>Voz</span>
              <select data-voice>
                <option value="pt-br">Português do Brasil</option>
                <option value="pt">Português de Portugal</option>
              </select>
              <button type="button" class="paje-hud-btn" data-test-voice>ouvir</button>
            </label>

            <label class="paje-field">
              <span>Velocidade</span>
              <input type="range" data-speed min="100" max="240" step="5" />
              <output data-speed-out></output>
            </label>

            <label class="paje-field">
              <span>Tom</span>
              <input type="range" data-pitch min="0" max="80" step="2" />
              <output data-pitch-out></output>
            </label>

            <p class="paje-field-note" data-voice-note></p>
          </fieldset>

          <!-- ------------------------------ aparência ------------------------------ -->
          <fieldset class="paje-settings-group">
            <legend>Aparência</legend>

            <label class="paje-field">
              <span>Tema</span>
              <select data-pick-theme>
                ${THEMES.map(t => `<option value="${t.id}">${t.label}</option>`).join('')}
              </select>
            </label>

            <label class="paje-field">
              <span>Papel de parede</span>
              <select data-pick-wallpaper>
                ${WALLPAPERS.map(w => `<option value="${w.id}">${escapeHtml(w.label)}</option>`).join('')}
              </select>
            </label>

            <label class="paje-field">
              <span>Modo</span>
              <select data-pick-mode>
                <option value="desktop">Área de trabalho</option>
                <option value="futurista">Futurista (HUD)</option>
              </select>
            </label>
          </fieldset>
        </div>

        <footer class="paje-settings-foot">
          <span data-root>—</span>
          <span>serviços no backend · aparência e agente neste navegador</span>
        </footer>
      </section>
    `;
  }

  /* -------------------------------- leitura -------------------------------- */

  async load() {
    const note = this.querySelector('[data-backend-note]');
    this.querySelector('[data-backend]').value = apiBase();
    note.textContent = apiBase()
      ? `o desktop encontrou o backend em ${apiBase()}`
      : 'o backend é a própria origem desta página';

    try {
      const settings = await readSettings();
      this.querySelector('[data-ollama]').value = settings.services.ollama;
      this.querySelector('[data-comfyui]').value = settings.services.comfyui;
      // Dizer onde os ajustes moram é parte do trabalho de um painel destes.
      this.querySelector('[data-root]').textContent = settings.file;

      const voz = settings.voice;
      this.querySelector('[data-voice-note]').textContent = voz.available
        ? `a voz sai do ${voz.engine}, nesta máquina`
        : 'nenhum sintetizador instalado — o agente responde por escrito';
      this.querySelectorAll('[data-test-voice]').forEach(b => { b.disabled = !voz.available; });
    } catch (error) {
      this.querySelector('[data-services-note]').textContent = `sem backend: ${error.message}`;
    }

    this.health();
    this.fillModels();

    this.querySelector('[data-pick-theme]').value = desktopState.get('theme');
    this.querySelector('[data-pick-wallpaper]').value = desktopState.get('wallpaper');
    this.querySelector('[data-pick-mode]').value = desktopState.get('mode');
    this.querySelector('[data-voice]').value = agent.voice;

    const speed = this.querySelector('[data-speed]');
    const pitch = this.querySelector('[data-pitch]');
    speed.value = agent.speed;
    pitch.value = agent.pitch;
    this.querySelector('[data-speed-out]').textContent = `${agent.speed} palavras/min`;
    this.querySelector('[data-pitch-out]').textContent = agent.pitch;
  }

  async health() {
    const marcar = (name, online) => {
      const dot = this.querySelector(`[data-dot-${name}]`);
      if (!dot) return;
      dot.dataset.on = String(Boolean(online));
      dot.title = online ? 'respondendo' : 'sem resposta';
    };

    try {
      const health = await readHealth();
      Object.entries(health.services).forEach(([name, info]) => marcar(name, info.online));
      this.querySelector('[data-services-note]').textContent = '';
    } catch (error) {
      ['ollama', 'comfyui'].forEach(name => marcar(name, false));
      this.querySelector('[data-services-note]').textContent = `sem backend: ${error.message}`;
    }
  }

  async fillModels() {
    const select = this.querySelector('[data-model]');
    const modelos = await agent.models();

    if (!modelos.length) {
      select.innerHTML = `<option>${escapeHtml(agent.model)}</option>`;
      select.disabled = true;
      return;
    }

    select.disabled = false;
    if (!modelos.includes(agent.model)) modelos.unshift(agent.model);
    select.innerHTML = modelos.map(nome =>
      `<option value="${escapeHtml(nome)}" ${nome === agent.model ? 'selected' : ''}>${escapeHtml(nome)}</option>`
    ).join('');
  }

  /* --------------------------------- ações --------------------------------- */

  async saveServices() {
    const botao = this.querySelector('[data-save]');
    botao.disabled = true;

    try {
      await writeSettings({
        ollama: this.querySelector('[data-ollama]').value,
        comfyui: this.querySelector('[data-comfyui]').value
      });

      await this.health();
      await this.fillModels();
      PajeToast.show({ type: 'success', title: 'Serviços', message: 'endereços guardados' });
    } catch (error) {
      PajeToast.show({ type: 'error', title: 'Serviços', message: error.message });
    } finally {
      botao.disabled = false;
    }
  }

  async useBackend() {
    const url = this.querySelector('[data-backend]').value;
    const found = await useApiBase(url);

    this.querySelector('[data-backend-note]').textContent = found === null
      ? 'nenhum backend respondeu nesse endereço'
      : `backend em ${found || 'própria origem'}`;

    await this.load();
  }

  close() {
    desktopState.set('settingsOpen', false);
  }

  setupEvents() {
    const modes = this.querySelector('[data-resolution]');
    const note = this.querySelector('[data-resolution-status]');
    const test = this.querySelector('[data-test-resolution]');
    const keep = this.querySelector('[data-keep-resolution]');
    const path = '/api/paje/tela';
    let token, timer;
    async function refresh() {
      try {
        const response = await fetch(path);
        if (!response.ok) throw Error();
        const state = await response.json();
        token = state.teste;
        modes.replaceChildren(...state.modos.map(m => new Option(m.replace('x', ' × '), m)));
        modes.value = state.atual;
        test.disabled = Boolean(token);
        keep.hidden = !token;
        note.textContent = token ? 'Confirme em até 15 segundos.' : 'Em uso: ' + state.atual;
        clearTimeout(timer);
        if (token) timer = setTimeout(refresh, 1000);
      } catch {
        test.disabled = true;
        keep.hidden = true;
        note.textContent = 'Controle de tela indisponível.';
      }
    }
    async function change(action, params) {
      try {
        const result = await fetch(path + '/' + action + '?' + new URLSearchParams(params), {method:'POST'});
        if (!result.ok) throw Error((await result.json()).detail);
        await refresh();
      } catch (error) {
        note.textContent = error.message;
      }
    }
    this.listen(test, 'click', () => change('testar', {modo:modes.value}));
    this.listen(keep, 'click', () => change('confirmar', {teste:token}));

    this.listen(this.querySelector('[data-close]'), 'click', () => this.close());
    this.listen(this.querySelector('[data-veil]'), 'click', () => this.close());
    this.listen(this.querySelector('[data-save]'), 'click', () => this.saveServices());
    this.listen(this.querySelector('[data-use-backend]'), 'click', () => this.useBackend());

    this.listen(this.querySelector('[data-recheck]'), 'click', async () => {
      await rediscoverApi();
      await this.load();
      PajeToast.show({ type: 'info', title: 'Serviços', message: 'estado atualizado' });
    });

    this.listen(this.querySelector('[data-model]'), 'change', (event) => {
      agent.setModel(event.target.value);
      PajeToast.show({ type: 'info', title: 'Agente', message: `modelo: ${event.target.value}` });
    });

    this.listen(this.querySelector('[data-voice]'), 'change', (event) => agent.setVoice(event.target.value));

    const speed = this.querySelector('[data-speed]');
    const pitch = this.querySelector('[data-pitch]');

    this.listen(speed, 'input', () => {
      agent.setSpeed(Number(speed.value));
      this.querySelector('[data-speed-out]').textContent = `${speed.value} palavras/min`;
    });

    this.listen(pitch, 'input', () => {
      agent.setPitch(Number(pitch.value));
      this.querySelector('[data-pitch-out]').textContent = pitch.value;
    });

    // Ouvir é o único teste que vale: o resto é opinião sobre número.
    this.listen(this.querySelector('[data-test-voice]'), 'click', async () => {
      await agent.enable();
      agent.speak('Eu sou o Pajé, o agente deste sistema. É assim que eu falo.');
    });

    this.listen(this.querySelector('[data-pick-theme]'), 'change', (e) => desktopState.set('theme', e.target.value));
    this.listen(this.querySelector('[data-pick-wallpaper]'), 'change', (e) => desktopState.set('wallpaper', e.target.value));
    this.listen(this.querySelector('[data-pick-mode]'), 'change', (e) => desktopState.set('mode', e.target.value));

    this.listen(window, 'keydown', (event) => {
      if (event.key === 'Escape' && desktopState.get('settingsOpen')) {
        event.stopImmediatePropagation();
        this.close();
      }
    });

    desktopState.subscribe('settingsOpen', ({ value }) => {
      this.classList.toggle('is-open', value);
      if (value) { this.load(); refresh(); } else { clearTimeout(timer); }
    });
  }
}

if (!customElements.get('paje-settings')) {
  customElements.define('paje-settings', PajeSettings);
}
