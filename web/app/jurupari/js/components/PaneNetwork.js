/**
 * Jurupari — <jurupari-network>
 *
 * Placas, endereços e wi-fi, pelo NetworkManager.
 *
 * Desligar uma placa é diferente de mudar o volume: pode cortar o caminho de
 * volta. Por isso a ação é em dois tempos — o botão pergunta antes de fazer —,
 * e as pontes virtuais do Docker ficam num grupo separado, para ninguém
 * desligar a rede da máquina achando que desliga um contêiner.
 */

import { JurupariPane } from './JurupariPane.js';
import { machine } from '../services/Machine.js';
import { escapeHtml } from '../../../../paje-ui/js/core/format.js';

export class PaneNetwork extends JurupariPane {
  constructor() {
    super();
    this.interval = 8000;
  }

  render() {
    this.innerHTML = this.frame(
      'Rede',
      'placas, endereços e wi-fi — pelo NetworkManager',
      '<p class="jur-empty">lendo as interfaces…</p>'
    );
  }

  async load() {
    const rede = await machine.network(true);

    if (!rede.available) {
      this.querySelector('[data-body]').innerHTML = `<p class="jur-empty">${escapeHtml(rede.reason)}</p>`;
      return;
    }

    const reais = rede.devices.filter(item => !item.virtual);
    const virtuais = rede.devices.filter(item => item.virtual);
    const temWifi = reais.some(item => item.type === 'wifi');

    this.querySelector('[data-body]').innerHTML = `
      <h3 class="jur-group-title">Interfaces</h3>
      ${reais.map(item => this.device(item)).join('') || '<p class="jur-empty">nenhuma placa física</p>'}

      <h3 class="jur-group-title">
        Wi-Fi
        <small>rádio ${escapeHtml(rede.wifi_radio)}</small>
      </h3>
      <div class="jur-wifi-head">
        <button type="button" class="jur-btn" data-radio="${rede.wifi_radio === 'enabled' ? 'off' : 'on'}">
          ${rede.wifi_radio === 'enabled' ? 'desligar o rádio' : 'ligar o rádio'}
        </button>
        <span class="jur-inline-note">
          ${temWifi ? '' : 'nenhuma placa sem fio nesta máquina'}
        </span>
      </div>
      ${(rede.networks || []).length ? `
        <div class="jur-wifi-list">
          ${rede.networks.map(item => `
            <div class="jur-wifi ${item.active ? 'is-active' : ''}">
              <span class="jur-wifi-signal" style="--signal: ${item.signal || 0}%"><i></i></span>
              <strong>${escapeHtml(item.ssid || '(rede oculta)')}</strong>
              <span>${escapeHtml(item.security)}</span>
              <span>${item.signal ?? '—'}%</span>
            </div>
          `).join('')}
        </div>` : ''}

      ${virtuais.length ? `
        <h3 class="jur-group-title">Virtuais <small>pontes do Docker e afins</small></h3>
        <div class="jur-virtual">
          ${virtuais.map(item => `
            <span class="${item.state.startsWith('connected') ? 'is-up' : ''}">${escapeHtml(item.device)}</span>
          `).join('')}
        </div>` : ''}
    `;
  }

  device(item) {
    const ligada = item.state.startsWith('connected');
    return `
      <article class="jur-device" data-device="${escapeHtml(item.device)}">
        <div class="jur-device-id">
          <paje-symbol name="devices" size="16"></paje-symbol>
          <span>
            <strong>${escapeHtml(item.device)} <small>${escapeHtml(item.type)}</small></strong>
            <small>${escapeHtml(item.connection || item.state)}</small>
          </span>
        </div>

        <div class="jur-device-net">
          <span><b>${escapeHtml(item.address || '—')}</b> endereço</span>
          <span><b>${escapeHtml(item.gateway || '—')}</b> roteador</span>
          <span><b>${escapeHtml((item.dns || []).join(', ') || '—')}</b> DNS</span>
        </div>

        <div class="jur-device-controls">
          <span class="jur-state" data-on="${ligada}">${ligada ? 'conectada' : escapeHtml(item.state)}</span>
          <button type="button" class="jur-btn ${ligada ? 'is-danger' : ''}"
                  data-toggle data-up="${ligada ? 'false' : 'true'}">
            ${ligada ? 'desligar' : 'ligar'}
          </button>
        </div>
      </article>
    `;
  }

  bind() {
    const corpo = this.querySelector('[data-body]');

    this.listen(corpo, 'click', async (event) => {
      const radio = event.target.closest('[data-radio]');
      if (radio) {
        try {
          await machine.setWifiRadio(radio.dataset.radio === 'on');
          this.refresh();
        } catch (error) {
          this.fail(error);
        }
        return;
      }

      const botao = event.target.closest('[data-toggle]');
      if (!botao) return;

      const device = botao.closest('[data-device]').dataset.device;
      const ligar = botao.dataset.up === 'true';

      // Em dois tempos: desligar a placa pode ser cortar o próprio caminho.
      if (!ligar && botao.dataset.sure !== 'true') {
        botao.dataset.sure = 'true';
        botao.textContent = 'confirmar';
        setTimeout(() => {
          if (!botao.isConnected) return;
          botao.dataset.sure = 'false';
          botao.textContent = 'desligar';
        }, 4000);
        return;
      }

      try {
        await machine.setDevice(device, ligar);
        this.refresh();
      } catch (error) {
        this.fail(error);
      }
    });
  }
}

if (!customElements.get('jurupari-network')) {
  customElements.define('jurupari-network', PaneNetwork);
}
