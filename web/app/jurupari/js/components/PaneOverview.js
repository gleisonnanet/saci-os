/**
 * Jurupari — <jurupari-overview>
 *
 * A casa inteira numa tela: a máquina, os dispositivos e os serviços de IA.
 * É a seção que responde "está tudo de pé?" sem obrigar ninguém a percorrer as
 * outras quatro.
 */

import { JurupariPane } from './JurupariPane.js';
import { machine } from '../services/Machine.js';
import { catalog, ROLES } from '../services/Catalog.js';
import { escapeHtml, formatDuration } from '../../../../paje-ui/js/core/format.js';

function bytes(valor) {
  const unidades = ['B', 'KB', 'MB', 'GB', 'TB'];
  let numero = Number(valor) || 0;
  let unidade = 0;
  while (numero >= 1024 && unidade < unidades.length - 1) {
    numero /= 1024;
    unidade += 1;
  }
  return `${numero.toFixed(unidade === 0 ? 0 : 1).replace('.', ',')} ${unidades[unidade]}`;
}

export class PaneOverview extends JurupariPane {
  constructor() {
    super();
    this.interval = 4000;
  }

  render() {
    this.innerHTML = this.frame(
      'Visão geral',
      'o estado real da máquina e dos serviços, relido a cada quatro segundos',
      '<p class="jur-empty">lendo a máquina…</p>'
    );
  }

  async load() {
    const response = await fetch('/api/saci/machine', { cache: 'no-store' });
    if (!response.ok) throw new Error('Não foi possível ler os dados do FreeBSD.');
    const system = await response.json();
    this.querySelector('[data-body]').innerHTML = `
      <section class="jur-cards">
        ${this.card('Sistema', escapeHtml(system.host), [escapeHtml(system.release)])}
        ${this.card('Processador', escapeHtml(system.arch), [system.cpus + ' CPUs'])}
        ${this.card('Disco do sistema', bytes(system.disk.free), ['livres de ' + bytes(system.disk.total)])}
      </section>`;

  }

  meter(titulo, percentual, detalhe) {
    const valor = Math.round(percentual);
    return `
      <article class="jur-meter" style="--fill: ${valor}%">
        <header><h3>${titulo}</h3><strong>${valor}<small>%</small></strong></header>
        <div class="jur-meter-track"><i></i></div>
        <p>${detalhe}</p>
      </article>
    `;
  }

  card(titulo, valor, linhas) {
    return `
      <article class="jur-card">
        <h3>${titulo}</h3>
        <strong>${valor}</strong>
        ${linhas.map(linha => `<p>${linha}</p>`).join('')}
      </article>
    `;
  }
}

if (!customElements.get('jurupari-overview')) {
  customElements.define('jurupari-overview', PaneOverview);
}
