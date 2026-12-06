/**
 * Pajé Desktop — WindowManager
 *
 * As janelas do modo desktop. Cada uma carrega uma aplicação num quadro; como
 * tudo vem da mesma origem, dá para ler o título real do documento.
 */

import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { appById, nativeById, rememberNative } from './AppRegistry.js';
import { native, screenRect } from './NativeApps.js';

let sequence = 0;

export class WindowManager {
  constructor() {
    /** @type {Array<object>} */
    this.windows = [];
    this.activeId = null;
    this.topZ = 10;
  }

  get active() {
    return this.windows.find(item => item.id === this.activeId) || null;
  }

  find(id) {
    return this.windows.find(item => item.id === id) || null;
  }

  /** Abre a aplicação; se já houver uma janela dela, apenas traz para frente. */
  open(appId) {
    const app = appById(appId);
    if (!app) {
      // Não é aplicação do Pajé: pode ser um programa da máquina.
      const programa = nativeById(appId);
      return programa ? this.openNative(programa) : null;
    }

    const existing = this.windows.find(item => item.appId === appId);
    if (existing) {
      if (existing.minimized) existing.minimized = false;
      this.focus(existing.id);
      return existing;
    }

    sequence += 1;
    // Cascata: cada janela nova nasce deslocada da anterior.
    const offset = (this.windows.length % 6) * 28;

    const win = {
      id: `w${sequence}`,
      appId,
      title: app.name,
      url: app.url,
      accent: app.accent,
      icon: app.icon,
      x: 90 + offset,
      y: 70 + offset,
      width: Math.min(app.width, window.innerWidth - 160),
      height: Math.min(app.height, window.innerHeight - 160),
      minimized: false,
      maximized: false,
      z: ++this.topZ
    };

    this.windows.push(win);
    this.activeId = win.id;
    this.emit();
    return win;
  }

  /* ---------------------------- janelas nativas ---------------------------- */

  /**
   * Um programa da máquina abre com a moldura primeiro e a janela depois.
   *
   * A ordem importa: só depois que o quadro existe na página é que se sabe
   * onde, na tela, o i3 deve pôr a janela. Abrir antes e posicionar depois
   * faria a janela piscar no canto errado.
   */
  openNative(programa) {
    const existente = this.windows.find(item => item.appId === programa.id);
    if (existente) {
      if (existente.minimized) this.toggleMinimize(existente.id);
      this.focus(existente.id);
      return existente;
    }

    sequence += 1;
    const offset = (this.windows.length % 6) * 28;

    const win = {
      id: `w${sequence}`,
      appId: programa.id,
      kind: 'native',
      title: programa.name,
      url: null,
      accent: programa.accent,
      icon: programa.icon,
      logo: programa.logo,
      /** O identificador da janela no i3; chega quando o programa abre. */
      conId: null,
      opening: true,
      error: null,
      x: 120 + offset,
      y: 90 + offset,
      width: Math.min(1000, window.innerWidth - 260),
      height: Math.min(680, window.innerHeight - 200),
      minimized: false,
      maximized: false,
      z: ++this.topZ
    };

    this.windows.push(win);
    this.activeId = win.id;
    // O que foi aberto agora é o que aparece no anel da próxima vez.
    rememberNative(programa.id);
    this.emit();
    return win;
  }

  /** O quadro existe: manda abrir o programa exatamente nele. */
  async attachNative(id, hole) {
    const win = this.find(id);
    if (!win || win.kind !== 'native' || win.conId) return;

    try {
      const resposta = await native.launch(win.appId, screenRect(hole));
      win.conId = resposta.window.id;
      if (resposta.window.name) win.title = resposta.window.name;

      // O programa pode ter recusado o tamanho pedido; a moldura se ajusta a
      // ele, não o contrário.
      this.fitTo(win, hole, resposta.window.rect);
    } catch (erro) {
      win.error = erro.message;
    } finally {
      win.opening = false;
      this.emit();
    }

    // Segunda conferência: há programas que se redimensionam um instante
    // depois de aparecer, e a moldura precisa acompanhar.
    if (!win.conId) return;
    setTimeout(async () => {
      try {
        const { rect } = await native.place(win.conId, screenRect(hole));
        this.fitTo(win, hole, rect);
      } catch {
        /* a janela pode ter sido fechada nesse meio-tempo */
      }
    }, 700);
  }

  /**
   * Ajusta a moldura ao tamanho que a janela realmente assumiu.
   *
   * Muitos programas declaram dimensões mínimas, e o i3 as respeita — a
   * Calculadora do GNOME não desce de 616 px de altura. Insistir no tamanho
   * pedido deixaria a moldura desenhada com uma medida e a janela com outra:
   * duas bordas visíveis onde deveria haver uma.
   */
  fitTo(win, hole, real) {
    if (!real || !real.width) return;

    const densidade = window.devicePixelRatio || 1;
    const quadro = hole.getBoundingClientRect();
    const moldura = hole.closest('.paje-window')?.getBoundingClientRect();
    if (!moldura) return;

    const largura = real.width / densidade;
    const altura = real.height / densidade;
    if (Math.abs(largura - quadro.width) < 2 && Math.abs(altura - quadro.height) < 2) return;

    // A diferença entre a janela e o buraco é a moldura: barra e bordas.
    win.width = Math.round(largura + (moldura.width - quadro.width));
    win.height = Math.round(altura + (moldura.height - quadro.height));
    win.maximized = false;
    this.emit();
  }

  /**
   * Cola a janela nativa no quadro.
   *
   * Durante um arrasto isto é chamado a cada quadro; o i3 não precisa de
   * sessenta ordens por segundo, e mandá-las engasga o arrasto. Uma a cada
   * 60 ms basta para o olho, e a última sempre chega.
   */
  placeNative(id, hole) {
    const win = this.find(id);
    if (!win?.conId) return;

    const agora = performance.now();
    const pendente = () => {
      win.placeTimer = null;
      win.placedAt = performance.now();
      native.place(win.conId, screenRect(hole)).catch(() => {});
    };

    if (!win.placedAt || agora - win.placedAt > 60) return pendente();

    clearTimeout(win.placeTimer);
    win.placeTimer = setTimeout(pendente, 60);
  }

  /**
   * Some com as janelas nativas sem fechá-las.
   *
   * Janela X fica acima do navegador, sempre — não há ordem de empilhamento
   * entre os dois mundos. Então, quando o HUD ou o menu abrem, elas vão para a
   * scratchpad do i3: saem da frente, continuam vivas, voltam intactas.
   */
  hideNative(esconder) {
    this.windows
      .filter(win => win.kind === 'native' && win.conId && !win.minimized)
      .forEach(win => {
        if (esconder === win.hidden) return;
        win.hidden = esconder;
        native.action(win.conId, esconder ? 'minimize' : 'restore').catch(() => {});
      });
  }

  close(id) {
    const win = this.find(id);
    if (win?.kind === 'native' && win.conId) native.action(win.conId, 'close').catch(() => {});

    this.windows = this.windows.filter(item => item.id !== id);
    if (this.activeId === id) {
      this.activeId = this.windows.at(-1)?.id || null;
    }
    this.emit();
  }

  focus(id) {
    const win = this.find(id);
    if (!win) return;

    win.z = ++this.topZ;
    win.minimized = false;
    this.activeId = id;

    if (win.kind === 'native' && win.conId) {
      win.hidden = false;
      native.action(win.conId, 'focus').catch(() => {});
    }

    this.emit();
  }

  /** Clicar na barra de tarefas alterna entre esconder e focar. */
  toggleMinimize(id) {
    const win = this.find(id);
    if (!win) return;

    if (win.minimized) {
      if (win.kind === 'native' && win.conId) {
        win.hidden = false;
        native.action(win.conId, 'restore').catch(() => {});
      }
      this.focus(id);
      return;
    }

    if (win.kind === 'native' && win.conId) {
      win.hidden = true;
      native.action(win.conId, 'minimize').catch(() => {});
    }

    win.minimized = true;
    if (this.activeId === id) {
      this.activeId = this.windows.find(item => !item.minimized)?.id || null;
    }
    this.emit();
  }

  toggleMaximize(id) {
    const win = this.find(id);
    if (!win) return;

    win.maximized = !win.maximized;
    this.focus(id);
  }

  move(id, x, y) {
    const win = this.find(id);
    if (!win || win.maximized) return;
    win.x = x;
    win.y = y;
  }

  resize(id, width, height) {
    const win = this.find(id);
    if (!win || win.maximized) return;
    win.width = Math.max(360, width);
    win.height = Math.max(240, height);
  }

  setTitle(id, title) {
    const win = this.find(id);
    if (!win || !title || win.title === title) return;
    win.title = title;
    this.emit();
  }

  minimizeAll() {
    this.windows.forEach(win => {
      win.minimized = true;
      if (win.kind === 'native' && win.conId && !win.hidden) {
        win.hidden = true;
        native.action(win.conId, 'minimize').catch(() => {});
      }
    });
    this.activeId = null;
    this.emit();
  }

  emit() {
    globalEventBus.emit('paje:windows', { manager: this });
  }
}

export const windows = new WindowManager();
