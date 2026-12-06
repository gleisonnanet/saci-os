/**
 * Curupira — <curupira-page>
 *
 * As páginas internas do navegador (paje://…): nova aba, histórico, favoritos,
 * busca local, configurações e sobre. São servidas pelo próprio app, então
 * respondem instantaneamente e não dependem de moldura.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml, pluralize } from '../../../../paje-ui/js/core/format.js';
import { tabs } from '../services/TabManager.js';
import { browserStore } from '../services/BrowserStore.js';
import { SCHEME, PAJE_APPS, EXTERNAL_SITES, hostOf } from '../services/Sites.js';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function formatWhen(iso) {
  const date = new Date(iso);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  return sameDay ? `hoje, ${time}` : `${String(date.getDate()).padStart(2, '0')} ${MONTHS[date.getMonth()]}, ${time}`;
}

export class CurupiraPage extends PajeElement {
  constructor() {
    super();
    this.url = `${SCHEME}inicio`;
  }

  /** @param {string} url */
  async show(url) {
    this.url = url;
    await this.draw();
  }

  get route() {
    const raw = this.url.slice(SCHEME.length);
    const [name, queryString] = raw.split('?');
    const params = new URLSearchParams(queryString || '');
    return { name: name || 'inicio', params };
  }

  render() {
    this.innerHTML = '<div class="cur-page" id="cur-page"></div>';
    this.draw();
  }

  async draw() {
    const host = this.querySelector('#cur-page');
    if (!host) return;

    const { name, params } = this.route;
    host.scrollTop = 0;

    switch (name) {
      case 'historico': host.innerHTML = await this.historyMarkup(); break;
      case 'favoritos': host.innerHTML = await this.bookmarksMarkup(); break;
      case 'busca': host.innerHTML = await this.searchMarkup(params.get('q') || ''); break;
      case 'config': host.innerHTML = await this.settingsMarkup(); break;
      case 'sobre': host.innerHTML = this.aboutMarkup(); break;
      default: host.innerHTML = await this.homeMarkup(); break;
    }
  }

  /* -------------------------------- páginas -------------------------------- */

  async homeMarkup() {
    const [history, bookmarks] = await Promise.all([browserStore.history(), browserStore.bookmarks()]);

    return `
      <header class="cur-page-hero">
        <curupira-mark size="72"></curupira-mark>
        <h1>Curupira</h1>
        <p>O Saci OS é feito de páginas. Este navegador percorre o sistema inteiro.</p>
      </header>

      <section class="cur-page-section">
        <h2>Aplicações do sistema</h2>
        <div class="cur-grid">
          ${PAJE_APPS.map(app => `
            <button type="button" class="cur-card" data-go="${escapeHtml(app.url)}" style="--accent: ${app.accent}">
              <span class="cur-card-icon"><paje-symbol name="${app.icon}" size="22"></paje-symbol></span>
              <strong>${escapeHtml(app.title)}</strong>
              <span>${escapeHtml(app.subtitle)}</span>
            </button>
          `).join('')}
        </div>
      </section>

      <section class="cur-page-section">
        <h2>Continuar de onde parou</h2>
        <div class="cur-rows">
          ${history.slice(0, 5).map(entry => `
            <button type="button" class="cur-row" data-go="${escapeHtml(entry.url)}">
              <paje-symbol name="clock" size="15"></paje-symbol>
              <span class="cur-row-title">${escapeHtml(entry.title)}</span>
              <span class="cur-row-sub">${escapeHtml(entry.url)}</span>
              <span class="cur-row-when">${formatWhen(entry.date)}</span>
            </button>
          `).join('') || '<p class="cur-empty">Nada no histórico ainda.</p>'}
        </div>
      </section>

      <section class="cur-page-section">
        <h2>Web aberta</h2>
        <p class="cur-note">
          Sites externos aparecem numa moldura. Muitos recusam ser embutidos, e
          o navegador não revela à página de cima quando isso acontece — por
          isso o Curupira avisa antes e deixa "abrir fora" sempre à mão.
        </p>
        <div class="cur-rows">
          ${EXTERNAL_SITES.map(site => `
            <button type="button" class="cur-row" data-go="${escapeHtml(site.url)}">
              <paje-symbol name="album" size="15"></paje-symbol>
              <span class="cur-row-title">${escapeHtml(site.title)}</span>
              <span class="cur-row-sub">${escapeHtml(site.url)}</span>
              <span class="cur-row-when">${site.frameable ? 'aceita moldura' : 'costuma recusar'}</span>
            </button>
          `).join('')}
        </div>
      </section>
    `;
  }

  async historyMarkup() {
    const history = await browserStore.history();

    return `
      <header class="cur-page-head">
        <h1>Histórico</h1>
        <div class="cur-page-head-actions">
          <span>${pluralize(history.length, 'página', 'páginas')}</span>
          <button type="button" class="cur-text-btn is-danger" data-clear-history>
            <paje-symbol name="trash" size="14"></paje-symbol> Limpar histórico
          </button>
        </div>
      </header>

      <div class="cur-rows">
        ${history.map(entry => `
          <div class="cur-row is-static">
            <paje-symbol name="clock" size="15"></paje-symbol>
            <button type="button" class="cur-row-title is-link" data-go="${escapeHtml(entry.url)}">${escapeHtml(entry.title)}</button>
            <span class="cur-row-sub">${escapeHtml(entry.url)}</span>
            <span class="cur-row-when">${formatWhen(entry.date)}</span>
            <button type="button" class="cur-row-remove" data-remove-history="${entry.id}" title="Remover">
              <paje-symbol name="close" size="12"></paje-symbol>
            </button>
          </div>
        `).join('') || '<p class="cur-empty">O histórico está vazio. As trilhas apagadas nunca chegam aqui.</p>'}
      </div>
    `;
  }

  async bookmarksMarkup() {
    const bookmarks = await browserStore.bookmarks();
    const folders = [...new Set(bookmarks.map(item => item.folder))];

    return `
      <header class="cur-page-head">
        <h1>Favoritos</h1>
        <div class="cur-page-head-actions"><span>${pluralize(bookmarks.length, 'item', 'itens')}</span></div>
      </header>

      ${folders.map(folder => `
        <section class="cur-page-section">
          <h2>${escapeHtml(folder)}</h2>
          <div class="cur-rows">
            ${bookmarks.filter(item => item.folder === folder).map(item => `
              <div class="cur-row is-static">
                <paje-symbol name="star-fill" size="15"></paje-symbol>
                <button type="button" class="cur-row-title is-link" data-go="${escapeHtml(item.url)}">${escapeHtml(item.title)}</button>
                <span class="cur-row-sub">${escapeHtml(item.url)}</span>
                <button type="button" class="cur-row-remove" data-remove-bookmark="${item.id}" title="Remover">
                  <paje-symbol name="close" size="12"></paje-symbol>
                </button>
              </div>
            `).join('')}
          </div>
        </section>
      `).join('')}
    `;
  }

  async searchMarkup(query) {
    const results = await browserStore.search(query);
    const total = results.apps.length + results.bookmarks.length + results.history.length;

    return `
      <header class="cur-page-head">
        <h1>Busca</h1>
        <div class="cur-page-head-actions">
          <span>${pluralize(total, 'resultado', 'resultados')} para <strong>${escapeHtml(query)}</strong></span>
        </div>
      </header>

      <p class="cur-note">
        O Curupira busca no que ele realmente alcança: as aplicações do Saci OS,
        seus favoritos e seu histórico. Para a web aberta, use o buscador do
        sistema.
      </p>

      <div class="cur-rows">
        <button type="button" class="cur-row is-outside" data-outside="${escapeHtml(query)}">
          <paje-symbol name="album" size="15"></paje-symbol>
          <span class="cur-row-title">Buscar "${escapeHtml(query)}" na web</span>
          <span class="cur-row-sub">abre fora do Saci OS</span>
        </button>
      </div>

      ${this.resultSection('Aplicações', results.apps.map(app => ({ title: app.title, url: app.url, sub: app.subtitle })))}
      ${this.resultSection('Favoritos', results.bookmarks.map(item => ({ title: item.title, url: item.url, sub: item.url })))}
      ${this.resultSection('Histórico', results.history.map(item => ({ title: item.title, url: item.url, sub: formatWhen(item.date) })))}

      ${total === 0 ? '<p class="cur-empty">Nada encontrado por aqui.</p>' : ''}
    `;
  }

  resultSection(title, rows) {
    if (!rows.length) return '';

    return `
      <section class="cur-page-section">
        <h2>${escapeHtml(title)}</h2>
        <div class="cur-rows">
          ${rows.map(row => `
            <button type="button" class="cur-row" data-go="${escapeHtml(row.url)}">
              <paje-symbol name="forward" size="15"></paje-symbol>
              <span class="cur-row-title">${escapeHtml(row.title)}</span>
              <span class="cur-row-sub">${escapeHtml(row.sub)}</span>
            </button>
          `).join('')}
        </div>
      </section>
    `;
  }

  async settingsMarkup() {
    const settings = await browserStore.settings();

    return `
      <header class="cur-page-head"><h1>Configurações</h1></header>

      <section class="cur-page-section">
        <h2>Início</h2>
        <label class="cur-field">
          <span>Página inicial</span>
          <input type="text" class="cur-input" data-setting="homepage" value="${escapeHtml(settings.homepage)}" />
        </label>
      </section>

      <section class="cur-page-section">
        <h2>Privacidade</h2>
        <label class="cur-switch-row">
          <span>
            <strong>Apagar rastros ao fechar</strong>
            <small>Limpa o histórico quando a janela é encerrada.</small>
          </span>
          <span class="cur-switch">
            <input type="checkbox" data-setting="clearOnExit" ${settings.clearOnExit ? 'checked' : ''} />
            <span></span>
          </span>
        </label>

        <label class="cur-switch-row">
          <span>
            <strong>Bloquear conteúdo de terceiros</strong>
            <small>Depende do backend para valer sobre sites externos.</small>
          </span>
          <span class="cur-switch">
            <input type="checkbox" data-setting="blockThirdParty" ${settings.blockThirdParty ? 'checked' : ''} />
            <span></span>
          </span>
        </label>
      </section>

      <section class="cur-page-section">
        <h2>Dados</h2>
        <button type="button" class="cur-text-btn is-danger" data-reset>
          <paje-symbol name="restore" size="14"></paje-symbol> Restaurar navegador
        </button>
      </section>
    `;
  }

  aboutMarkup() {
    return `
      <header class="cur-page-hero">
        <curupira-mark size="84"></curupira-mark>
        <h1>Curupira</h1>
        <p>Navegador do Saci OS</p>
      </header>

      <section class="cur-page-section">
        <p class="cur-prose">
          O Curupira guarda as trilhas da mata e tem os pés virados: quem segue
          seus rastros vai para o lado errado. Daí o nome — navegar e, quando
          convém, não deixar rastro.
        </p>
        <p class="cur-prose">
          Este navegador roda dentro de um navegador, e isso define o que ele
          alcança. As aplicações do Saci OS são servidas da mesma origem: nelas
          o Curupira lê o título, acompanha a navegação interna, busca no texto
          da página e mostra as informações do documento. Sites externos entram
          numa moldura — e muitos recusam, como qualquer moldura na web.
        </p>
        <p class="cur-prose">
          Há um limite que não dá para contornar daqui: quando um site recusa a
          moldura, o navegador não conta isso à página que embute — um site que
          carregou e um que foi bloqueado produzem os mesmos sinais. Quem pode
          saber é o backend, lendo os cabeçalhos antes de abrir; até lá, o
          Curupira prefere avisar a fingir que detectou.
        </p>
        <p class="cur-prose">
          O que depende do backend: leitura de cabeçalhos, perfis, extensões,
          bloqueio real de rastreadores e downloads.
        </p>
      </section>
    `;
  }

  /* ------------------------------- interação ------------------------------- */

  setupEvents() {
    this.listen(this, 'click', async (event) => {
      const go = event.target.closest('[data-go]');
      if (go) return tabs.navigate(go.dataset.go);

      const outside = event.target.closest('[data-outside]');
      if (outside) {
        window.open(`https://duckduckgo.com/?q=${encodeURIComponent(outside.dataset.outside)}`, '_blank', 'noopener');
        return;
      }

      if (event.target.closest('[data-clear-history]')) {
        await browserStore.clearHistory();
        return this.draw();
      }

      const removeHistory = event.target.closest('[data-remove-history]');
      if (removeHistory) {
        await browserStore.removeHistory(removeHistory.dataset.removeHistory);
        return this.draw();
      }

      const removeBookmark = event.target.closest('[data-remove-bookmark]');
      if (removeBookmark) {
        await browserStore.removeBookmark(removeBookmark.dataset.removeBookmark);
        globalEventBus.emit('curupira:bookmarks-changed');
        return this.draw();
      }

      if (event.target.closest('[data-reset]')) {
        await browserStore.reset();
        globalEventBus.emit('curupira:bookmarks-changed');
        return this.draw();
      }
    });

    this.listen(this, 'change', async (event) => {
      const field = event.target.closest('[data-setting]');
      if (!field) return;

      const value = field.type === 'checkbox' ? field.checked : field.value;
      await browserStore.setSetting(field.dataset.setting, value);
    });
  }
}

if (!customElements.get('curupira-page')) {
  customElements.define('curupira-page', CurupiraPage);
}
