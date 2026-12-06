/**
 * Pajé Desktop — <paje-windows>
 *
 * As janelas do modo desktop.
 *
 * Um cuidado que define o componente: as janelas nunca são redesenhadas em
 * bloco. Cada uma carrega uma aplicação num quadro, e recriar o quadro
 * recarregaria o app a cada mudança de estado. Então mantemos um elemento por
 * janela e mexemos só no que mudou — posição, tamanho, ordem, título.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml } from '../../../../paje-ui/js/core/format.js';
import { windows } from '../services/WindowManager.js';

/**
 * A folha que veste a aplicação para viver dentro da concha — ver
 * `css/embedded.css`. É lida uma vez e injetada em cada quadro: um `<style>`
 * pronto entra de imediato, enquanto um `<link>` chegaria depois da primeira
 * pintura e a moldura de dentro apareceria por um instante.
 */
const EMBEDDED_STYLE = new URL('../../css/embedded.css', import.meta.url);
let embeddedCss = null;

async function embeddedStyle() {
  if (embeddedCss === null) {
    embeddedCss = await fetch(EMBEDDED_STYLE).then(response => response.text()).catch(() => '');
  }
  return embeddedCss;
}

export class PajeWindows extends PajeElement {
  constructor() {
    super();
    /** @type {Map<string, HTMLElement>} */
    this.elements = new Map();
  }

  render() {
    this.innerHTML = '<div class="paje-windows" id="paje-windows"></div>';
  }

  sync() {
    const host = this.querySelector('#paje-windows');
    if (!host) return;

    const seen = new Set();

    windows.windows.forEach(win => {
      seen.add(win.id);
      let element = this.elements.get(win.id);

      if (!element) {
        element = this.create(win);
        host.appendChild(element);
        this.elements.set(win.id, element);
      }

      this.update(element, win);
    });

    // Janelas fechadas saem do DOM.
    this.elements.forEach((element, id) => {
      if (seen.has(id)) return;
      element.remove();
      this.elements.delete(id);
    });
  }

  /** O corpo de uma janela: o quadro da aplicação web, ou o buraco da nativa. */
  body(win) {
    if (win.kind !== 'native') {
      return `
        <iframe src="${escapeHtml(win.url)}" title="${escapeHtml(win.title)}"
                sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-modals allow-downloads"></iframe>
        <div class="paje-window-veil" data-veil></div>
      `;
    }

    // O buraco é onde o i3 encaixa a janela de verdade. O que se desenha aqui
    // só aparece quando ela não está no lugar — abrindo, escondida ou falhou.
    return `
      <div class="paje-native-hole" data-hole>
        <span class="paje-native-state" data-native-state hidden>janela do sistema</span>
      </div>
      <div class="paje-window-veil" data-veil></div>
    `;
  }

  create(win) {
    const element = document.createElement('div');
    // O quadro nasce coberto nos dois casos. Na aplicação web, até a folha de
    // estilo entrar — sem isso a moldura própria dela pisca. No programa
    // nativo, até a janela existir e ser encaixada: um hachurado parado com
    // "abrindo…" escrito não diz que algo está acontecendo; um giro diz.
    element.className = 'paje-window is-loading';
    element.dataset.window = win.id;
    element.style.setProperty('--accent', win.accent);

    element.innerHTML = `
      <header class="paje-window-bar" data-drag>
        <paje-symbol name="${win.icon}" size="14"></paje-symbol>
        <span class="paje-window-title" data-title>${escapeHtml(win.title)}</span>
        <div class="paje-window-buttons">
          <button type="button" class="paje-wbtn is-min" data-act="min" title="Minimizar"></button>
          <button type="button" class="paje-wbtn is-max" data-act="max" title="Maximizar"></button>
          <button type="button" class="paje-wbtn is-close" data-act="close" title="Fechar"></button>
        </div>
      </header>

      <div class="paje-window-body">${this.body(win)}</div>

      <span class="paje-window-grip" data-resize></span>
    `;

    element.classList.toggle('is-native', win.kind === 'native');
    this.bindWindow(element, win.id);

    if (win.kind === 'native') {
      // O quadro precisa existir na página antes de o programa abrir: é dele
      // que sai a posição de tela onde o i3 vai encaixar a janela.
      requestAnimationFrame(() => windows.attachNative(win.id, element.querySelector('[data-hole]')));
    } else {
      this.dressFrame(element, win.id);
    }

    return element;
  }

  update(element, win) {
    element.classList.toggle('is-active', win.id === windows.activeId);
    element.classList.toggle('is-minimized', win.minimized);
    element.classList.toggle('is-maximized', win.maximized);
    element.style.zIndex = String(win.z);

    if (!win.maximized) {
      element.style.left = `${win.x}px`;
      element.style.top = `${win.y}px`;
      element.style.width = `${win.width}px`;
      element.style.height = `${win.height}px`;
    }

    const title = element.querySelector('[data-title]');
    if (title && title.textContent !== win.title) title.textContent = win.title;

    if (win.kind !== 'native') return;

    // O giro some quando a janela existe; o que fica atrás dela nunca é visto,
    // a não ser que ela esteja escondida ou não tenha aberto.
    element.classList.toggle('is-loading', Boolean(win.opening));

    const estado = element.querySelector('[data-native-state]');
    if (estado) {
      estado.textContent = win.error
        ? `não consegui abrir: ${win.error}`
        : 'janela do sistema';
      estado.classList.toggle('is-error', Boolean(win.error));
      estado.hidden = Boolean(win.opening);
    }

    // Maximizar e restaurar mudam o quadro sem passar pelo arrasto.
    if (win.conId && !win.minimized) {
      windows.placeNative(win.id, element.querySelector('[data-hole]'));
    }
  }

  /**
   * O quadro é da mesma origem, e isso paga duas coisas: dá para ler o título
   * de verdade da aplicação e dá para vesti-la para o lado de dentro — tirando
   * a moldura que ela desenha quando é aberta sozinha.
   */
  dressFrame(element, id) {
    const frame = element.querySelector('iframe');

    frame.addEventListener('load', async () => {
      try {
        const doc = frame.contentDocument;
        if (!doc) throw new Error('documento fora de alcance');

        doc.documentElement.dataset.pajeEmbedded = 'true';

        const style = doc.createElement('style');
        style.id = 'paje-embedded';
        style.textContent = await embeddedStyle();
        doc.head.appendChild(style);

        if (doc.title) windows.setTitle(id, doc.title);
      } catch {
        /* outra origem: fica o nome do registro e a moldura da aplicação */
      } finally {
        element.classList.remove('is-loading');
      }
    });
  }

  bindWindow(element, id) {
    element.addEventListener('pointerdown', () => windows.focus(id), { capture: true });

    element.querySelectorAll('[data-act]').forEach(button => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        const action = button.dataset.act;
        if (action === 'close') return windows.close(id);
        if (action === 'min') return windows.toggleMinimize(id);
        return windows.toggleMaximize(id);
      });
    });

    element.querySelector('[data-drag]').addEventListener('dblclick', () => windows.toggleMaximize(id));
    this.bindDrag(element, id);
    this.bindResize(element, id);
  }

  /**
   * Arrastar e redimensionar cobrem o quadro com um véu: sem isso o ponteiro
   * entra no documento da aplicação e o gesto morre no meio.
   */
  withVeil(element, handler) {
    const veil = element.querySelector('[data-veil]');
    veil.classList.add('is-on');

    const finish = () => {
      veil.classList.remove('is-on');
      document.removeEventListener('pointermove', handler);
      document.removeEventListener('pointerup', finish);
    };

    document.addEventListener('pointermove', handler);
    document.addEventListener('pointerup', finish);
  }

  bindDrag(element, id) {
    const bar = element.querySelector('[data-drag]');

    bar.addEventListener('pointerdown', (event) => {
      if (event.target.closest('[data-act]')) return;

      const win = windows.find(id);
      if (!win || win.maximized) return;

      const startX = event.clientX - win.x;
      const startY = event.clientY - win.y;

      const buraco = element.querySelector('[data-hole]');

      const onMove = (move) => {
        const x = Math.max(-win.width + 120, move.clientX - startX);
        const y = Math.max(0, Math.min(window.innerHeight - 60, move.clientY - startY));
        windows.move(id, x, y);
        element.style.left = `${x}px`;
        element.style.top = `${y}px`;
        // A janela nativa vem junto, no mesmo gesto.
        if (buraco) windows.placeNative(id, buraco);
      };

      this.withVeil(element, onMove);
    });
  }

  bindResize(element, id) {
    const grip = element.querySelector('[data-resize]');

    grip.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
      const win = windows.find(id);
      if (!win || win.maximized) return;

      const startX = event.clientX;
      const startY = event.clientY;
      const startWidth = win.width;
      const startHeight = win.height;

      const buraco = element.querySelector('[data-hole]');

      const onMove = (move) => {
        const width = startWidth + (move.clientX - startX);
        const height = startHeight + (move.clientY - startY);
        windows.resize(id, width, height);
        element.style.width = `${windows.find(id).width}px`;
        element.style.height = `${windows.find(id).height}px`;
        if (buraco) windows.placeNative(id, buraco);
      };

      this.withVeil(element, onMove);
    });
  }

  setupEvents() {
    globalEventBus.on('paje:windows', () => this.sync());
    this.sync();
  }
}

if (!customElements.get('paje-windows')) {
  customElements.define('paje-windows', PajeWindows);
}
