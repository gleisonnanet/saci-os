/**
 * Jurupari — <jurupari-display>
 *
 * Tela e câmeras.
 *
 * A lista de modos não é uma tabela nossa: é o que o monitor declarou ao
 * xrandr. E a troca só acontece para um modo dessa lista — trocar para um modo
 * inventado é a forma clássica de ficar com a tela preta e sem como voltar.
 */

import { JurupariPane } from './JurupariPane.js';
import { machine } from '../services/Machine.js';
import { escapeHtml } from '../../../../paje-ui/js/core/format.js';

export class PaneDisplay extends JurupariPane {
  render() {
    this.innerHTML = this.frame(
      'Tela e câmeras',
      'resolução, taxa de atualização e os dispositivos de vídeo do kernel',
      '<p class="jur-empty">lendo as saídas de vídeo…</p>'
    );
  }

  async load() {
    const [tela, video] = await Promise.all([machine.display(), machine.video()]);

    if (!tela.available) {
      this.querySelector('[data-body]').innerHTML = `<p class="jur-empty">${escapeHtml(tela.reason)}</p>`;
      return;
    }

    const ligados = tela.outputs.filter(item => item.connected);
    const desligados = tela.outputs.filter(item => !item.connected);

    this.querySelector('[data-body]').innerHTML = `
      <h3 class="jur-group-title">Monitores</h3>
      ${ligados.map(saida => this.output(saida)).join('')}

      ${desligados.length ? `
        <p class="jur-inline-note">
          sem monitor: ${desligados.map(item => escapeHtml(item.name)).join(', ')}
        </p>` : ''}

      <h3 class="jur-group-title">Câmeras <small>do kernel, em /dev</small></h3>
      ${video.devices.length ? `
        <div class="jur-camera-grid">
          ${video.devices.map(item => `
            <article class="jur-camera ${item.capture ? 'is-capture' : ''}">
              <strong>${escapeHtml(item.name)}</strong>
              <code>${escapeHtml(item.path)}</code>
              <span>${item.capture ? 'captura de imagem' : 'metadados'}</span>
            </article>
          `).join('')}
        </div>
        <div class="jur-preview">
          <video data-video autoplay muted playsinline></video>
          <div class="jur-preview-side">
            <p>A prévia abre pelo navegador, que pede permissão — é o mesmo
               caminho que qualquer aplicação usa para ver a câmera.</p>
            <button type="button" class="jur-btn" data-preview>ver imagem</button>
            <p class="jur-inline-note" data-preview-note></p>
          </div>
        </div>`
        : '<p class="jur-empty">nenhum dispositivo de vídeo neste computador</p>'}
    `;
  }

  output(saida) {
    const atual = saida.current || {};
    const taxas = (saida.modes.find(item => item.mode === atual.mode) || saida.modes[0] || {}).rates || [];

    return `
      <article class="jur-output" data-output="${escapeHtml(saida.name)}">
        <div class="jur-output-id">
          <paje-symbol name="desktop" size="16"></paje-symbol>
          <span>
            <strong>${escapeHtml(saida.name)}${saida.primary ? ' · primária' : ''}</strong>
            <small>em uso: ${escapeHtml(atual.mode || saida.resolution || '?')}
                   ${atual.rate ? `a ${atual.rate} Hz` : ''}</small>
          </span>
        </div>

        <div class="jur-output-controls">
          <label>
            <span>Resolução</span>
            <select data-mode>
              ${saida.modes.map(item => `
                <option value="${item.mode}" ${item.mode === atual.mode ? 'selected' : ''}>${item.mode}</option>
              `).join('')}
            </select>
          </label>

          <label>
            <span>Taxa</span>
            <select data-rate>
              ${taxas.map(taxa => `
                <option value="${taxa}" ${taxa === atual.rate ? 'selected' : ''}>${taxa} Hz</option>
              `).join('')}
            </select>
          </label>

          <button type="button" class="jur-btn is-strong" data-apply>aplicar</button>
        </div>
      </article>
    `;
  }

  bind() {
    const corpo = this.querySelector('[data-body]');

    // Trocar a resolução muda as taxas possíveis: a lista acompanha.
    this.listen(corpo, 'change', async (event) => {
      const select = event.target.closest('[data-mode]');
      if (!select) return;

      const tela = await machine.display();
      const saida = tela.outputs.find(item => item.name === select.closest('[data-output]').dataset.output);
      const modo = saida?.modes.find(item => item.mode === select.value);

      const taxas = select.closest('.jur-output').querySelector('[data-rate]');
      taxas.innerHTML = (modo?.rates || []).map(taxa => `<option value="${taxa}">${taxa} Hz</option>`).join('');
    });

    this.listen(corpo, 'click', async (event) => {
      if (event.target.closest('[data-apply]')) {
        const bloco = event.target.closest('[data-output]');
        try {
          await machine.setMode(
            bloco.dataset.output,
            bloco.querySelector('[data-mode]').value,
            Number(bloco.querySelector('[data-rate]').value) || null
          );
          this.refresh();
        } catch (error) {
          this.fail(error);
        }
        return;
      }

      if (event.target.closest('[data-preview]')) this.preview();
    });
  }

  async preview() {
    const nota = this.querySelector('[data-preview-note]');
    const video = this.querySelector('[data-video]');

    try {
      const fluxo = await navigator.mediaDevices.getUserMedia({ video: true });
      video.srcObject = fluxo;
      video.dataset.on = 'true';

      const trilha = fluxo.getVideoTracks()[0];
      const ajustes = trilha.getSettings();
      nota.textContent = `${trilha.label || 'câmera'} · ${ajustes.width}×${ajustes.height}`;
    } catch (error) {
      nota.textContent = error.name === 'NotAllowedError'
        ? 'o navegador negou o acesso à câmera'
        : `não consegui abrir a câmera (${error.name})`;
    }
  }

  deactivate() {
    super.deactivate();
    // Sair da seção apaga a luz da câmera: ninguém fica sendo filmado por
    // uma aba que já não está à vista.
    const video = this.querySelector('[data-video]');
    video?.srcObject?.getTracks?.().forEach(trilha => trilha.stop());
    if (video) video.srcObject = null;
  }
}

if (!customElements.get('jurupari-display')) {
  customElements.define('jurupari-display', PaneDisplay);
}
