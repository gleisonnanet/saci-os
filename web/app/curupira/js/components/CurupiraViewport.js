/**
 * Curupira — <curupira-viewport>
 *
 * A área de conteúdo. É aqui que mora o limite honesto deste navegador:
 *
 * • Páginas internas (paje://) são componentes deste próprio app.
 * • Aplicações do Saci OS vêm da mesma origem — então dá para ler o título,
 *   acompanhar a navegação por dentro, buscar no texto e inspecionar o
 *   documento, como faria um navegador de verdade.
 * • Sites externos entram numa moldura. Muitos recusam (X-Frame-Options /
 *   frame-ancestors) — e o navegador não conta à página de cima se a moldura
 *   foi recusada: um site que carregou e um que foi bloqueado produzem
 *   exatamente os mesmos sinais (evento load, contentDocument null,
 *   location ilegível). Isso foi medido, não suposto. Por isso o Curupira não
 *   finge detectar: ele avisa antes e deixa a saída à mão.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml } from '../../../../paje-ui/js/core/format.js';
import { tabs } from '../services/TabManager.js';
import { curupiraState } from '../services/CurupiraState.js';
import { kindOf, hostOf } from '../services/Sites.js';
import './CurupiraPage.js';

/** Tempo até desistir de um site que não responde. */
const LOAD_TIMEOUT_MS = 8000;
/** Intervalo do acompanhamento de navegação interna. */
const WATCH_MS = 500;

export class CurupiraViewport extends PajeElement {
  constructor() {
    super();
    this.renderedUrl = null;
    this.renderedTab = null;
    this.timeout = null;
    this.watcher = null;
    /** @type {Array<HTMLElement>} Ocorrências marcadas pela busca na página. */
    this.hits = [];
    this.hitIndex = -1;
  }

  render() {
    this.innerHTML = `
      <div class="cur-viewport" id="cur-viewport">
        <div class="cur-notice" id="cur-notice" hidden></div>

        <div class="cur-stage" id="cur-stage">
          <curupira-page id="cur-internal" hidden></curupira-page>
          <!--
            O sandbox é deliberado: sem "allow-top-navigation", um site
            embutido não consegue arrastar a janela do Saci OS para fora.
            "allow-same-origin" não dá acesso à nossa origem a conteúdo
            externo (a origem vem da URL) — mantê-lo serve para que o
            about:blank de uma moldura recusada continue legível, que é como
            o Curupira detecta a recusa.
          -->
          <iframe id="cur-frame" class="cur-frame" title="Conteúdo da aba" hidden
                  sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-modals"></iframe>
          <div class="cur-state" id="cur-state" hidden></div>
        </div>

        <div class="cur-findbar" id="cur-findbar" hidden>
          <paje-symbol name="search" size="14"></paje-symbol>
          <input type="text" id="cur-find-input" placeholder="Buscar na página" spellcheck="false" autocomplete="off" />
          <span class="cur-find-count" id="cur-find-count">0/0</span>
          <button type="button" class="cur-icon-btn is-sm" id="cur-find-prev" title="Anterior">
            <paje-symbol name="chevron-down" size="13" style="transform: rotate(180deg)"></paje-symbol>
          </button>
          <button type="button" class="cur-icon-btn is-sm" id="cur-find-next" title="Próxima">
            <paje-symbol name="chevron-down" size="13"></paje-symbol>
          </button>
          <button type="button" class="cur-icon-btn is-sm" id="cur-find-close" title="Fechar (Esc)">
            <paje-symbol name="close" size="13"></paje-symbol>
          </button>
        </div>
      </div>

      <aside class="cur-info" id="cur-info-panel" hidden></aside>
    `;
  }

  get frame() {
    return this.querySelector('#cur-frame');
  }

  /** O documento do quadro, quando a origem permite ler. */
  frameDocument() {
    try {
      const doc = this.frame?.contentDocument;
      return doc && doc.location ? doc : null;
    } catch {
      return null;
    }
  }

  resolve(url) {
    try {
      return new URL(url, location.href).href;
    } catch {
      return url;
    }
  }

  /* ------------------------------ carregamento ------------------------------ */

  apply(reason) {
    const tab = tabs.active;
    if (!tab) return;

    const changedTab = tab.id !== this.renderedTab;
    const changedUrl = tab.url !== this.renderedUrl;

    // 'sync' veio de dentro do quadro: só anotar, nunca recarregar.
    if (reason === 'sync' && !changedTab) {
      this.renderedUrl = tab.url;
      return;
    }

    if (reason === 'reload' || changedTab || changedUrl) {
      this.open(tab, reason === 'reload');
    }

    this.applyZoom(tab);
  }

  open(tab, force = false) {
    this.stopWatching();
    this.clearFind();

    this.renderedTab = tab.id;
    this.renderedUrl = tab.url;

    const internal = this.querySelector('#cur-internal');
    const frame = this.frame;
    const state = this.querySelector('#cur-state');

    state.hidden = true;
    this.setNotice(tab);

    if (kindOf(tab.url) === 'internal') {
      frame.hidden = true;
      frame.src = 'about:blank';
      internal.hidden = false;
      internal.show(tab.url);
      tabs.settle(tab.id, { title: hostOf(tab.url) });
      return;
    }

    internal.hidden = true;
    frame.hidden = false;

    const target = this.resolve(tab.url);
    if (force || frame.src !== target) {
      frame.src = target;
    }

    clearTimeout(this.timeout);
    this.timeout = setTimeout(() => this.fail(tab, 'timeout'), LOAD_TIMEOUT_MS);
  }

  onFrameLoad() {
    clearTimeout(this.timeout);

    const tab = tabs.active;
    if (!tab || kindOf(tab.url) === 'internal') return;

    const doc = this.frameDocument();

    if (doc) {
      tabs.settle(tab.id, { title: doc.title || hostOf(tab.url) });
      this.startWatching();
      this.refreshInfo();
      return;
    }

    // Origem diferente e legítima: dá para exibir, não dá para inspecionar.
    tabs.settle(tab.id, { title: hostOf(tab.url) });
    this.refreshInfo();
  }

  fail(tab, kind) {
    clearTimeout(this.timeout);
    tabs.settle(tab.id, { error: kind });

    const state = this.querySelector('#cur-state');
    const frame = this.frame;
    if (!state) return;

    frame.hidden = true;
    state.hidden = false;

    const messages = {
      timeout: {
        title: 'A página não respondeu',
        body: `Não houve resposta de <strong>${escapeHtml(hostOf(tab.url))}</strong> a tempo. Pode ser a rede, ou o site pode
               estar recusando a conexão.`
      }
    };

    const message = messages[kind] || messages.timeout;

    state.innerHTML = `
      <div class="cur-state-box">
        <paje-symbol name="eye-off" size="46"></paje-symbol>
        <h2>${message.title}</h2>
        <p>${message.body}</p>
        <div class="cur-state-actions">
          <button type="button" class="cur-pill-btn is-primary" data-outside>
            <paje-symbol name="album" size="14"></paje-symbol> Abrir fora do Saci OS
          </button>
          <button type="button" class="cur-pill-btn" data-retry>
            <paje-symbol name="refresh" size="14"></paje-symbol> Tentar de novo
          </button>
        </div>
      </div>
    `;
  }

  /** Aviso discreto no topo, conforme o tipo de endereço. */
  setNotice(tab) {
    const notice = this.querySelector('#cur-notice');
    if (!notice) return;

    if (tab.incognito) {
      notice.hidden = false;
      notice.className = 'cur-notice is-incognito';
      notice.innerHTML = `
        <paje-symbol name="eye-off" size="14"></paje-symbol>
        <span>Trilha apagada — esta aba não entra no histórico.</span>
      `;
      return;
    }

    if (kindOf(tab.url) === 'web') {
      notice.hidden = false;
      notice.className = 'cur-notice is-web';
      notice.innerHTML = `
        <paje-symbol name="album" size="14"></paje-symbol>
        <span>Site externo: o Curupira exibe, mas não lê o conteúdo. Se a área ficar em branco, o site recusou a moldura.</span>
        <button type="button" class="cur-notice-btn" data-outside>abrir fora</button>
      `;
      return;
    }

    notice.hidden = true;
  }

  /* ------------------------ navegação por dentro ------------------------ */

  startWatching() {
    this.stopWatching();

    this.watcher = setInterval(() => {
      const doc = this.frameDocument();
      const tab = tabs.active;
      if (!doc || !tab) return this.stopWatching();

      const current = doc.location.href;
      if (current !== this.resolve(tab.url) && current !== 'about:blank') {
        tabs.syncUrl(tab.id, current);
        tabs.settle(tab.id, { title: doc.title || hostOf(current) });
        this.renderedUrl = tabs.active?.url ?? null;
        this.refreshInfo();
      }
    }, WATCH_MS);
  }

  stopWatching() {
    if (this.watcher) clearInterval(this.watcher);
    this.watcher = null;
  }

  /* --------------------------------- zoom --------------------------------- */

  /** Escala a moldura inteira: funciona mesmo sem acesso ao documento. */
  applyZoom(tab) {
    const frame = this.frame;
    if (!frame) return;

    const zoom = tab.zoom || 1;
    frame.style.transform = zoom === 1 ? '' : `scale(${zoom})`;
    frame.style.transformOrigin = '0 0';
    frame.style.width = zoom === 1 ? '100%' : `${100 / zoom}%`;
    frame.style.height = zoom === 1 ? '100%' : `${100 / zoom}%`;
  }

  /* ---------------------------- busca na página ---------------------------- */

  clearFind() {
    const doc = this.frameDocument();
    this.hits = [];
    this.hitIndex = -1;

    if (!doc) return;
    doc.querySelectorAll('mark.cur-find-hit').forEach(mark => {
      const parent = mark.parentNode;
      parent.replaceChild(doc.createTextNode(mark.textContent), mark);
      parent.normalize();
    });
  }

  find(query) {
    this.clearFind();

    const count = this.querySelector('#cur-find-count');
    const doc = this.frameDocument();

    if (!doc) {
      if (count) count.textContent = 'indisponível';
      return;
    }
    if (!query || query.length < 2) {
      if (count) count.textContent = '0/0';
      return;
    }

    // A busca percorre os nós de texto e embrulha cada ocorrência.
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        const tag = node.parentElement?.tagName;
        if (!tag || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(tag)) return NodeFilter.FILTER_REJECT;
        return node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });

    const needle = query.toLowerCase();
    const targets = [];
    let node = walker.nextNode();
    while (node) {
      if (node.nodeValue.toLowerCase().includes(needle)) targets.push(node);
      node = walker.nextNode();
    }

    targets.forEach(textNode => {
      const parts = textNode.nodeValue.split(new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig'));
      const fragment = doc.createDocumentFragment();

      parts.forEach(part => {
        if (part.toLowerCase() === needle) {
          const mark = doc.createElement('mark');
          mark.className = 'cur-find-hit';
          mark.textContent = part;
          fragment.appendChild(mark);
          this.hits.push(mark);
        } else if (part) {
          fragment.appendChild(doc.createTextNode(part));
        }
      });

      textNode.parentNode.replaceChild(fragment, textNode);
    });

    this.injectFindStyle(doc);
    if (this.hits.length) this.gotoHit(0);
    else if (count) count.textContent = '0/0';
  }

  injectFindStyle(doc) {
    if (doc.getElementById('cur-find-style')) return;

    const style = doc.createElement('style');
    style.id = 'cur-find-style';
    style.textContent = `
      mark.cur-find-hit { background: #F3B53F; color: #101010; border-radius: 2px; }
      mark.cur-find-hit.is-current { background: #E67E22; color: #FFF; box-shadow: 0 0 0 2px rgba(230,126,34,.45); }
    `;
    doc.head?.appendChild(style);
  }

  gotoHit(index) {
    if (!this.hits.length) return;

    this.hits.forEach(hit => hit.classList.remove('is-current'));
    this.hitIndex = (index + this.hits.length) % this.hits.length;

    const hit = this.hits[this.hitIndex];
    hit.classList.add('is-current');
    hit.scrollIntoView({ block: 'center', behavior: 'smooth' });

    const count = this.querySelector('#cur-find-count');
    if (count) count.textContent = `${this.hitIndex + 1}/${this.hits.length}`;
  }

  /* --------------------------- informações da página --------------------------- */

  refreshInfo() {
    const panel = this.querySelector('#cur-info-panel');
    if (!panel || curupiraState.get('panel') !== 'info') {
      if (panel) panel.hidden = true;
      return;
    }

    panel.hidden = false;
    const tab = tabs.active;
    const doc = this.frameDocument();

    if (!tab) return;

    if (!doc) {
      panel.innerHTML = `
        <header class="cur-info-head"><h2>Informações da página</h2></header>
        <p class="cur-info-note">
          Esta página vem de outra origem. O navegador exibe o conteúdo, mas a
          política de mesma origem impede ler o documento — nenhum navegador
          embutido consegue.
        </p>
        <dl class="cur-info-rows">
          ${this.infoRow('Endereço', escapeHtml(tab.url))}
          ${this.infoRow('Origem', escapeHtml(hostOf(tab.url)))}
        </dl>
      `;
      return;
    }

    const count = (selector) => doc.querySelectorAll(selector).length;

    panel.innerHTML = `
      <header class="cur-info-head"><h2>Informações da página</h2></header>

      <dl class="cur-info-rows">
        ${this.infoRow('Título', escapeHtml(doc.title || '—'))}
        ${this.infoRow('Endereço', escapeHtml(doc.location.href.replace(location.origin, '')))}
        ${this.infoRow('Codificação', escapeHtml(doc.characterSet || '—'))}
        ${this.infoRow('Idioma', escapeHtml(doc.documentElement.lang || '—'))}
      </dl>

      <header class="cur-info-head"><h2>Documento</h2></header>
      <dl class="cur-info-rows">
        ${this.infoRow('Elementos', String(count('*')))}
        ${this.infoRow('Títulos', String(count('h1, h2, h3, h4, h5, h6')))}
        ${this.infoRow('Links', String(count('a[href]')))}
        ${this.infoRow('Imagens', String(count('img')))}
        ${this.infoRow('Folhas de estilo', String(count('link[rel="stylesheet"], style')))}
        ${this.infoRow('Scripts', String(count('script')))}
        ${this.infoRow('Componentes Tribo', String(count('paje-symbol, paje-icon')))}
      </dl>

      <p class="cur-info-note">
        Leitura possível porque esta página é servida da mesma origem do
        Curupira — é o caso de todas as aplicações do Saci OS.
      </p>
    `;
  }

  infoRow(label, value) {
    return `<div class="cur-info-row"><dt>${label}</dt><dd>${value}</dd></div>`;
  }

  /* ------------------------------- interação ------------------------------- */

  setupEvents() {
    this.listen(this.frame, 'load', () => this.onFrameLoad());

    this.listen(this, 'click', (event) => {
      if (event.target.closest('[data-outside]')) {
        const tab = tabs.active;
        if (tab) window.open(this.resolve(tab.url), '_blank', 'noopener');
        return;
      }
      if (event.target.closest('[data-retry]')) {
        return tabs.reload();
      }
    });

    const findInput = this.querySelector('#cur-find-input');
    let debounce = null;

    this.listen(findInput, 'input', () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => this.find(findInput.value), 200);
    });

    this.listen(findInput, 'keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        this.gotoHit(this.hitIndex + (event.shiftKey ? -1 : 1));
      } else if (event.key === 'Escape') {
        event.preventDefault();
        curupiraState.set('findOpen', false);
      }
    });

    this.listen(this.querySelector('#cur-find-next'), 'click', () => this.gotoHit(this.hitIndex + 1));
    this.listen(this.querySelector('#cur-find-prev'), 'click', () => this.gotoHit(this.hitIndex - 1));
    this.listen(this.querySelector('#cur-find-close'), 'click', () => curupiraState.set('findOpen', false));

    globalEventBus.on('curupira:tabs', ({ reason }) => this.apply(reason));

    globalEventBus.on('curupira:zoom', (delta) => {
      const tab = tabs.active;
      if (!tab) return;
      tabs.setZoom(tab.id, delta === 0 ? 1 : tab.zoom + delta);
    });

    globalEventBus.on('curupira:open-outside', () => {
      const tab = tabs.active;
      if (tab) window.open(this.resolve(tab.url), '_blank', 'noopener');
    });

    curupiraState.subscribe('findOpen', ({ value }) => {
      const bar = this.querySelector('#cur-findbar');
      if (!bar) return;

      bar.hidden = !value;
      if (value) {
        findInput.focus();
        findInput.select();
        if (findInput.value) this.find(findInput.value);
      } else {
        this.clearFind();
      }
    });

    curupiraState.subscribe('panel', () => this.refreshInfo());

    this.apply('init');
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopWatching();
    clearTimeout(this.timeout);
  }
}

if (!customElements.get('curupira-viewport')) {
  customElements.define('curupira-viewport', CurupiraViewport);
}
