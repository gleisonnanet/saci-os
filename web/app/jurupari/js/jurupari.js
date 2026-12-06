/**
 * Jurupari — Painel de Controle do Saci OS
 *
 * Jurupari é o legislador: nas histórias do Amazonas, aquele que traz as
 * regras da casa. É o nome certo para o app que decide como a máquina se
 * comporta — que placa fala, que tela mostra, quem responde por cada papel da
 * inteligência artificial.
 *
 * O módulo principal faz três coisas: acha o backend, troca de seção e mantém
 * viva só a seção à vista. Todo o resto é dos componentes.
 */

import { globalEventBus } from '../../../paje-ui/js/core/EventBus.js';
import { discoverApi, apiBase, apiFetch } from '../../../paje-ui/js/core/Api.js';
import { live } from '../../../paje-ui/js/core/Events.js';
import '../../../paje-ui/js/components/PajeSymbol.js';

import './components/JurupariTitlebar.js';
import './components/JurupariSidebar.js';
import './components/JurupariStatusbar.js';
import './components/PaneOverview.js';
import './components/PaneAudio.js';
import './components/PaneDisplay.js';
import './components/PaneNetwork.js';
import './components/PaneAI.js';

export class Jurupari {
  constructor() {
    this.panes = [...document.querySelectorAll('[data-section]')];
    this.current = null;

    globalEventBus.on('jurupari:secao', (secao) => this.show(secao.id));
    this.bindShortcuts();

    // A barra lateral escolhe a seção inicial ao nascer, durante a leitura do
    // documento — antes deste orquestrador existir para ouvir. Pedir de novo
    // é o que faz a primeira seção entrar em cena.
    const lateral = document.querySelector('jurupari-sidebar');
    lateral?.select(lateral.querySelector('.is-active')?.dataset.go || 'visao');

    this.findBackend();
  }

  /** Só a seção à vista lê a máquina; as outras ficam paradas. */
  show(id) {
    this.panes.forEach(pane => {
      if (pane.dataset.section === id) {
        pane.activate?.();
        this.current = pane;
      } else {
        pane.deactivate?.();
      }
    });
  }

  async findBackend() {
    await discoverApi();

    let online = false;
    try {
      online = (await apiFetch('/api/health')).ok;
    } catch {
      online = false;
    }

    globalEventBus.emit('jurupari:backend', { base: apiBase(), online });

    // O canal ao vivo só faz sentido com backend achado.
    if (online) live.start();

    // A seção inicial só carrega depois de saber onde o backend está.
    if (this.current) this.current.refresh?.();
  }

  bindShortcuts() {
    window.addEventListener('keydown', (event) => {
      const alvo = event.target;
      if (alvo instanceof HTMLElement
        && (alvo.matches('input, select, textarea') || alvo.isContentEditable)) return;

      // Os números percorrem as seções, na ordem da barra lateral.
      const indice = Number(event.key) - 1;
      const botoes = [...document.querySelectorAll('[data-go]')];
      if (Number.isInteger(indice) && botoes[indice]) {
        event.preventDefault();
        botoes[indice].click();
        return;
      }

      if (event.key === 'F5' || (event.ctrlKey && event.key.toLowerCase() === 'r')) {
        event.preventDefault();
        this.current?.refresh?.();
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.jurupari = new Jurupari();
});
