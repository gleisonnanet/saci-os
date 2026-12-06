/**
 * Jurupari — <jurupari-audio>
 *
 * Saídas, entradas e volume, direto no PipeWire da máquina.
 *
 * Um detalhe que o painel de controle do sistema operacional costuma esconder:
 * toda saída tem um "monitor" do lado das entradas — gravar por ele é gravar o
 * que está tocando, não o que se fala. Aqui eles aparecem, separados e
 * nomeados, em vez de virarem microfones misteriosos numa lista só.
 */

import { JurupariPane } from './JurupariPane.js';
import { machine } from '../services/Machine.js';
import { escapeHtml } from '../../../../paje-ui/js/core/format.js';

export class PaneAudio extends JurupariPane {
  constructor() {
    super();
    this.interval = 6000;
  }

  render() {
    this.innerHTML = this.frame(
      'Áudio',
      'o que toca, o que ouve e em que volume — pelo PipeWire',
      '<p class="jur-empty">lendo os dispositivos…</p>'
    );
  }

  async load() {
    const audio = await machine.audio();

    if (!audio.available) {
      this.querySelector('[data-body]').innerHTML = `<p class="jur-empty">${escapeHtml(audio.reason)}</p>`;
      return;
    }

    const entradas = audio.sources.filter(item => !item.monitor);
    const monitores = audio.sources.filter(item => item.monitor);

    this.querySelector('[data-body]').innerHTML = `
      <h3 class="jur-group-title">Saídas <small>${audio.server}</small></h3>
      ${audio.sinks.map(item => this.device(item, 'sink', item.name === audio.default_sink)).join('')}

      <h3 class="jur-group-title">Entradas</h3>
      ${entradas.length
        ? entradas.map(item => this.device(item, 'source', item.name === audio.default_source)).join('')
        : '<p class="jur-empty">nenhum microfone encontrado</p>'}

      ${monitores.length ? `
        <h3 class="jur-group-title">Monitores <small>gravam o que está tocando</small></h3>
        <div class="jur-monitors">
          ${monitores.map(item => `<span>${escapeHtml(item.description)}</span>`).join('')}
        </div>` : ''}
    `;
  }

  device(item, kind, padrao) {
    return `
      <article class="jur-device ${padrao ? 'is-default' : ''}" data-kind="${kind}"
               data-name="${escapeHtml(item.name)}">
        <div class="jur-device-id">
          <paje-symbol name="${kind === 'sink' ? (item.mute ? 'volume-mute' : 'volume') : 'waveform'}" size="16"></paje-symbol>
          <span>
            <strong>${escapeHtml(item.description)}</strong>
            <small>${escapeHtml(item.port || item.sample || '')}${padrao ? ' · padrão' : ''}</small>
          </span>
        </div>

        <div class="jur-device-controls">
          <button type="button" class="jur-icon-btn" data-mute title="${item.mute ? 'Ativar som' : 'Silenciar'}">
            <paje-symbol name="${item.mute ? 'volume-mute' : 'volume-low'}" size="15"></paje-symbol>
          </button>
          <input type="range" min="0" max="150" step="1" value="${item.volume ?? 0}" data-volume
                 aria-label="Volume de ${escapeHtml(item.description)}" />
          <output data-out>${item.volume ?? 0}%</output>
          <button type="button" class="jur-btn" data-default ${padrao ? 'disabled' : ''}>
            ${padrao ? 'em uso' : 'usar'}
          </button>
        </div>
      </article>
    `;
  }

  bind() {
    // Um ouvinte no corpo inteiro: a lista é redesenhada a cada leitura, e
    // religar ouvintes a cada quatro segundos é como se perdem eventos.
    const corpo = this.querySelector('[data-body]');

    this.listen(corpo, 'input', (event) => {
      const range = event.target.closest('[data-volume]');
      if (!range) return;
      range.closest('.jur-device').querySelector('[data-out]').textContent = `${range.value}%`;
    });

    this.listen(corpo, 'change', async (event) => {
      const range = event.target.closest('[data-volume]');
      if (!range) return;
      const device = range.closest('.jur-device');
      try {
        await machine.setVolume(device.dataset.kind, device.dataset.name, Number(range.value));
      } catch (error) {
        this.fail(error);
      }
    });

    this.listen(corpo, 'click', async (event) => {
      const device = event.target.closest('.jur-device');
      if (!device) return;

      try {
        if (event.target.closest('[data-default]')) {
          await machine.setDefault(device.dataset.kind, device.dataset.name);
          return this.refresh();
        }
        if (event.target.closest('[data-mute]')) {
          const mudo = device.querySelector('[data-mute] paje-symbol').getAttribute('name') === 'volume-mute';
          await machine.setMute(device.dataset.kind, device.dataset.name, !mudo);
          return this.refresh();
        }
      } catch (error) {
        this.fail(error);
      }
    });
  }
}

if (!customElements.get('jurupari-audio')) {
  customElements.define('jurupari-audio', PaneAudio);
}
