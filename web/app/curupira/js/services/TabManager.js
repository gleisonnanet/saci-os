/**
 * Curupira — TabManager
 *
 * As abas e o histórico de navegação de cada uma. Vivem em memória: uma aba é
 * sessão, não dado persistido.
 */

import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { SCHEME, hostOf, kindOf } from './Sites.js';
import { browserStore } from './BrowserStore.js';

let sequence = 0;

export class TabManager {
  constructor() {
    /** @type {Array<object>} */
    this.tabs = [];
    this.activeId = null;
  }

  get active() {
    return this.tabs.find(tab => tab.id === this.activeId) || null;
  }

  tab(id) {
    return this.tabs.find(item => item.id === id) || null;
  }

  /**
   * @param {string} url
   * @param {{incognito?: boolean, background?: boolean}} [options]
   */
  open(url = `${SCHEME}inicio`, { incognito = false, background = false } = {}) {
    sequence += 1;
    const tab = {
      id: `t${sequence}`,
      url,
      title: hostOf(url),
      loading: kindOf(url) !== 'internal',
      error: null,
      incognito,
      zoom: 1,
      /** Pilha de navegação própria da aba. */
      stack: [url],
      index: 0
    };

    this.tabs.push(tab);
    if (!background) this.activeId = tab.id;

    this.record(tab);
    this.emit();
    return tab;
  }

  close(id) {
    const index = this.tabs.findIndex(tab => tab.id === id);
    if (index === -1) return;

    this.tabs.splice(index, 1);

    if (!this.tabs.length) {
      this.open();
      return;
    }
    if (this.activeId === id) {
      this.activeId = this.tabs[Math.max(0, index - 1)].id;
    }
    this.emit();
  }

  activate(id) {
    if (!this.tab(id) || this.activeId === id) return;
    this.activeId = id;
    this.emit();
  }

  /** Próxima/anterior aba, para o Ctrl+Tab. */
  cycle(step) {
    if (this.tabs.length < 2) return;
    const index = this.tabs.findIndex(tab => tab.id === this.activeId);
    const next = (index + step + this.tabs.length) % this.tabs.length;
    this.activate(this.tabs[next].id);
  }

  navigate(url, id = this.activeId) {
    const tab = this.tab(id);
    if (!tab || !url) return;

    // Navegar depois de voltar descarta o que havia à frente.
    tab.stack = tab.stack.slice(0, tab.index + 1);
    tab.stack.push(url);
    tab.index = tab.stack.length - 1;

    this.load(tab, url);
  }

  load(tab, url) {
    tab.url = url;
    tab.title = hostOf(url);
    tab.error = null;
    tab.loading = kindOf(url) !== 'internal';

    this.record(tab);
    this.emit();
  }

  back(id = this.activeId) {
    const tab = this.tab(id);
    if (!tab || tab.index <= 0) return;
    tab.index -= 1;
    this.load(tab, tab.stack[tab.index]);
  }

  forward(id = this.activeId) {
    const tab = this.tab(id);
    if (!tab || tab.index >= tab.stack.length - 1) return;
    tab.index += 1;
    this.load(tab, tab.stack[tab.index]);
  }

  reload(id = this.activeId) {
    const tab = this.tab(id);
    if (!tab) return;
    tab.loading = kindOf(tab.url) !== 'internal';
    tab.error = null;
    this.emit('reload');
  }

  canBack(id = this.activeId) {
    const tab = this.tab(id);
    return Boolean(tab && tab.index > 0);
  }

  canForward(id = this.activeId) {
    const tab = this.tab(id);
    return Boolean(tab && tab.index < tab.stack.length - 1);
  }

  /**
   * A página navegou por dentro do quadro (o usuário clicou num link).
   * Atualiza a pilha sem recarregar — recarregar aqui criaria um laço.
   */
  syncUrl(id, url) {
    const tab = this.tab(id);
    if (!tab || tab.url === url) return;

    tab.stack = tab.stack.slice(0, tab.index + 1);
    tab.stack.push(url);
    tab.index = tab.stack.length - 1;
    tab.url = url;
    tab.title = hostOf(url);

    this.record(tab);
    this.emit('sync');
  }

  /** O quadro terminou de carregar (ou falhou). */
  settle(id, { title = null, error = null } = {}) {
    const tab = this.tab(id);
    if (!tab) return;

    tab.loading = false;
    tab.error = error;
    if (title) {
      tab.title = title;
      this.record(tab);
    }
    this.emit();
  }

  setZoom(id, zoom) {
    const tab = this.tab(id);
    if (!tab) return;
    tab.zoom = Math.max(0.5, Math.min(2.5, zoom));
    this.emit();
  }

  /** Só o que não é página interna nem trilha apagada vira histórico. */
  record(tab) {
    browserStore.visit({ url: tab.url, title: tab.title, incognito: tab.incognito });
  }

  emit(reason = 'change') {
    globalEventBus.emit('curupira:tabs', { manager: this, reason });
  }
}

export const tabs = new TabManager();
