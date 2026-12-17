/**
 * Curupira — BrowserStore
 *
 * Histórico, favoritos e configurações. Abas vivem em memória (são sessão),
 * o resto é persistido.
 *
 * O "modo trilha apagada" do Curupira é real: navegação numa aba desse tipo
 * não entra no histórico — os rastros apontam para o lado errado, como os pés
 * do personagem.
 */

import { SCHEME, PAJE_APPS, hostOf } from './Sites.js';

const DATA_KEY = 'curupira_data';
const DATA_VERSION_KEY = 'curupira_data_version';
const DATA_VERSION = '1';

function hoursAgo(hours) {
  return new Date(Date.now() - hours * 3600000).toISOString();
}

function daysAgo(days) {
  return hoursAgo(days * 24);
}

function buildSeed() {
  return {
    bookmarks: [
      { id: 'bk-saci', title: 'Saci', url: '../saci/index.html', folder: 'Saci OS' },
      { id: 'bk-uirapuru', title: 'Uirapuru', url: '../UirapuruPlayer/index.html', folder: 'Saci OS' },
      { id: 'bk-boitata', title: 'Boitatá', url: '../BoitatáPlayer/index.html', folder: 'Saci OS' },
      { id: 'bk-tupa', title: 'Tupã', url: '../TupãMail/index.html', folder: 'Saci OS' },
      { id: 'bk-ui', title: 'Tribo UI', url: '../../paje-ui/index.html', folder: 'Saci OS' },
      { id: 'bk-exemplo', title: 'Exemplo', url: 'https://example.com', folder: 'Web' }
    ],
    history: [
      { id: 'h-1', title: 'Saci', url: '../saci/index.html', date: hoursAgo(1) },
      { id: 'h-2', title: 'Uirapuru', url: '../UirapuruPlayer/index.html', date: hoursAgo(3) },
      { id: 'h-3', title: 'Tupã', url: '../TupãMail/index.html', date: hoursAgo(6) },
      { id: 'h-4', title: 'Tribo UI', url: '../../paje-ui/index.html', date: daysAgo(1) },
      { id: 'h-5', title: 'Boitatá', url: '../BoitatáPlayer/index.html', date: daysAgo(2) }
    ],
    settings: {
      homepage: `${SCHEME}inicio`,
      searchScope: 'local',
      blockThirdParty: true,
      clearOnExit: false
    }
  };
}

export class LocalBrowserDriver {
  constructor() {
    setTimeout(() => this.ensureSeed(), 0); // não travar a inicialização do app
    // this.ensureSeed();
  }

  ensureSeed() {
    if (localStorage.getItem(DATA_VERSION_KEY) !== DATA_VERSION || !localStorage.getItem(DATA_KEY)) {
      localStorage.setItem(DATA_KEY, JSON.stringify(buildSeed()));
      localStorage.setItem(DATA_VERSION_KEY, DATA_VERSION);
    }
  }

  read() {
    try {
      return JSON.parse(localStorage.getItem(DATA_KEY)) || buildSeed();
    } catch {
      return buildSeed();
    }
  }

  write(data) {
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
  }

  reset() {
    localStorage.removeItem(DATA_KEY);
    localStorage.removeItem(DATA_VERSION_KEY);
    this.ensureSeed();
  }
}

export class BrowserStore {
  constructor(driver = new LocalBrowserDriver()) {
    this.driver = driver;
  }

  /* ------------------------------- histórico ------------------------------- */

  async history() {
    return [...this.driver.read().history].sort((a, b) => new Date(b.date) - new Date(a.date));
  }

  /** Registra a visita; páginas internas e trilha apagada não entram. */
  async visit({ url, title, incognito = false }) {
    if (incognito || url.startsWith(SCHEME)) return;

    const data = this.driver.read();
    // Uma entrada por endereço: revisitar apenas atualiza a data.
    data.history = data.history.filter(entry => entry.url !== url);
    data.history.unshift({
      id: `h-${Date.now()}`,
      url,
      title: title || hostOf(url),
      date: new Date().toISOString()
    });
    data.history = data.history.slice(0, 300);

    this.driver.write(data);
  }

  async removeHistory(id) {
    const data = this.driver.read();
    data.history = data.history.filter(entry => entry.id !== id);
    this.driver.write(data);
  }

  async clearHistory() {
    const data = this.driver.read();
    const count = data.history.length;
    data.history = [];
    this.driver.write(data);
    return count;
  }

  /* ------------------------------- favoritos ------------------------------- */

  async bookmarks() {
    return this.driver.read().bookmarks;
  }

  async isBookmarked(url) {
    return this.driver.read().bookmarks.some(item => item.url === url);
  }

  /** Alterna o favorito e devolve o novo estado. */
  async toggleBookmark({ url, title }) {
    const data = this.driver.read();
    const existing = data.bookmarks.find(item => item.url === url);

    if (existing) {
      data.bookmarks = data.bookmarks.filter(item => item.url !== url);
      this.driver.write(data);
      return false;
    }

    data.bookmarks.push({
      id: `bk-${Date.now()}`,
      url,
      title: title || hostOf(url),
      folder: 'Web'
    });
    this.driver.write(data);
    return true;
  }

  async removeBookmark(id) {
    const data = this.driver.read();
    data.bookmarks = data.bookmarks.filter(item => item.id !== id);
    this.driver.write(data);
  }

  /* ----------------------------- configurações ----------------------------- */

  async settings() {
    return this.driver.read().settings;
  }

  async setSetting(key, value) {
    const data = this.driver.read();
    data.settings[key] = value;
    this.driver.write(data);
    return data.settings;
  }

  /* -------------------------------- busca -------------------------------- */

  /**
   * Sugestões da barra de endereço: aplicações do sistema, favoritos e
   * histórico, na ordem em que fazem sentido para quem está digitando.
   */
  async suggest(query, limit = 8) {
    const needle = String(query).trim().toLowerCase();
    if (!needle) return [];

    const data = this.driver.read();
    const matches = (text) => String(text).toLowerCase().includes(needle);

    const apps = PAJE_APPS
      .filter(app => matches(app.title) || matches(app.subtitle))
      .map(app => ({ kind: 'app', title: app.title, subtitle: app.subtitle, url: app.url, icon: app.icon }));

    const bookmarks = data.bookmarks
      .filter(item => matches(item.title) || matches(item.url))
      .map(item => ({ kind: 'bookmark', title: item.title, subtitle: item.url, url: item.url, icon: 'star' }));

    const history = data.history
      .filter(item => matches(item.title) || matches(item.url))
      .map(item => ({ kind: 'history', title: item.title, subtitle: item.url, url: item.url, icon: 'clock' }));

    // Sem repetir o mesmo endereço vindo de fontes diferentes.
    const seen = new Set();
    return [...apps, ...bookmarks, ...history]
      .filter(item => (seen.has(item.url) ? false : seen.add(item.url)))
      .slice(0, limit);
  }

  /** Busca local: o universo que o navegador realmente alcança. */
  async search(query) {
    const needle = String(query).trim().toLowerCase();
    if (!needle) return { apps: [], bookmarks: [], history: [] };

    const data = this.driver.read();
    const matches = (text) => String(text).toLowerCase().includes(needle);

    return {
      apps: PAJE_APPS.filter(app => matches(app.title) || matches(app.subtitle)),
      bookmarks: data.bookmarks.filter(item => matches(item.title) || matches(item.url)),
      history: data.history.filter(item => matches(item.title) || matches(item.url)).slice(0, 20)
    };
  }

  async reset() {
    this.driver.reset();
  }
}

export const browserStore = new BrowserStore();
