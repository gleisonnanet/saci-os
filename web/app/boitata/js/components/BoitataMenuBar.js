/**
 * Boitatá — <boitata-menu-bar>
 *
 * Barra de menus no espírito do VLC: Mídia, Reprodução, Áudio, Vídeo, Legenda
 * e Ferramentas. É por aqui que se chega aos painéis administrativos.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml } from '../../../../paje-ui/js/core/format.js';
import { boitataState } from '../services/BoitataState.js';
import { playback } from '../services/PlaybackEngine.js';
import './BoitataMark.js';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export class BoitataMenuBar extends PajeElement {
  constructor() {
    super();
    this.openMenu = null;
  }

  /** Cada menu é montado na hora: os itens dependem do estado atual. */
  menus() {
    const media = playback.current;

    return {
      'Mídia': [
        { label: 'Abrir arquivo…', shortcut: 'Ctrl+O', action: () => globalEventBus.emit('boitata:open', 'file') },
        { label: 'Abrir pasta…', action: () => globalEventBus.emit('boitata:open', 'folder') },
        { label: 'Abrir fluxo de rede…', shortcut: 'Ctrl+N', action: () => globalEventBus.emit('boitata:open', 'network') },
        { separator: true },
        { label: 'Informações da mídia', shortcut: 'Ctrl+I', action: () => this.openPanel('info') },
        { separator: true },
        { label: 'Sair', action: () => globalEventBus.emit('boitata:window', 'close') }
      ],
      'Reprodução': [
        { label: playback.playing ? 'Pausar' : 'Reproduzir', shortcut: 'Espaço', action: () => playback.toggle() },
        { label: 'Parar', shortcut: 'S', action: () => playback.stop() },
        { separator: true },
        { label: 'Anterior', action: () => playback.previous() },
        { label: 'Próximo', action: () => playback.next() },
        { separator: true },
        ...SPEEDS.map(speed => ({
          label: `Velocidade ${speed}×`,
          checked: playback.rate === speed,
          action: () => playback.setRate(speed)
        })),
        { separator: true },
        ...(media?.chapters || []).map(chapter => ({
          label: `Capítulo · ${chapter.title}`,
          action: () => playback.jumpToChapter(chapter.time)
        }))
      ],
      'Áudio': [
        ...(media?.audioTracks || []).map(track => ({
          label: `Trilha · ${track.label}`,
          checked: playback.audioTrack === track.id,
          action: () => playback.setTrack('audio', track.id)
        })),
        { separator: true },
        { label: playback.muted ? 'Reativar som' : 'Silenciar', shortcut: 'M', action: () => playback.toggleMute() },
        { label: 'Aumentar volume', action: () => playback.setVolume(playback.volume + 0.05) },
        { label: 'Diminuir volume', action: () => playback.setVolume(playback.volume - 0.05) },
        { separator: true },
        { label: 'Equalizador', checked: boitataState.get('equalizerOn'), action: () => this.openPanel('equalizer') },
        { label: 'Sincronizar áudio', action: () => this.openPanel('sync') }
      ],
      'Vídeo': [
        { label: 'Tela cheia', shortcut: 'F', action: () => globalEventBus.emit('boitata:fullscreen') },
        { separator: true },
        { label: 'Efeitos e filtros', action: () => this.openPanel('effects') },
        { label: 'Capturar quadro', action: () => globalEventBus.emit('boitata:snapshot') },
        { separator: true },
        { label: 'Quadro a quadro', shortcut: 'E', action: () => playback.stepFrame(1) }
      ],
      'Legenda': [
        ...(media?.subtitleTracks || []).map(track => ({
          label: track.label,
          checked: playback.subtitleTrack === track.id,
          action: () => playback.setTrack('subtitle', track.id)
        })),
        { separator: true },
        { label: 'Adicionar arquivo de legenda…', action: () => globalEventBus.emit('boitata:open', 'subtitle') },
        { label: 'Sincronizar legenda', action: () => this.openPanel('sync') }
      ],
      'Ferramentas': [
        { label: 'Informações da mídia', shortcut: 'Ctrl+I', action: () => this.openPanel('info') },
        { label: 'Estatísticas', action: () => this.openPanel('stats') },
        { label: 'Equalizador', action: () => this.openPanel('equalizer') },
        { label: 'Efeitos e filtros', action: () => this.openPanel('effects') },
        { label: 'Sincronia de trilhas', action: () => this.openPanel('sync') },
        { separator: true },
        {
          label: boitataState.get('playlistOpen') ? 'Ocultar lista de reprodução' : 'Mostrar lista de reprodução',
          shortcut: 'Ctrl+L',
          action: () => boitataState.toggle('playlistOpen')
        },
        { label: 'Restaurar mídias de exemplo', action: () => globalEventBus.emit('boitata:reset') }
      ]
    };
  }

  openPanel(panel) {
    boitataState.set('activePanel', panel);
    boitataState.set('panelsOpen', true);
  }

  render() {
    this.innerHTML = `
      <div class="boi-menubar">
        <div class="boi-brand">
          <boitata-mark size="26"></boitata-mark>
          <strong>Boitatá</strong>
        </div>

        <nav class="boi-menus" id="boi-menus">
          ${Object.keys(this.menus()).map(name => `
            <button type="button" class="boi-menu-btn" data-menu="${escapeHtml(name)}">${escapeHtml(name)}</button>
          `).join('')}
        </nav>

        <div class="boi-menubar-actions">
          <button type="button" class="boi-icon-btn" id="boi-theme" title="Alternar tema">
            <paje-symbol name="theme" size="15"></paje-symbol>
          </button>
          <button type="button" class="boi-icon-btn" id="boi-toggle-panels" title="Painéis (Ctrl+P)">
            <paje-symbol name="panel-right" size="15"></paje-symbol>
          </button>
          <div class="boi-window-controls">
            <button type="button" class="boi-win-btn is-min" data-window="minimize" title="Minimizar"></button>
            <button type="button" class="boi-win-btn is-max" data-window="maximize" title="Maximizar"></button>
            <button type="button" class="boi-win-btn is-close" data-window="close" title="Fechar"></button>
          </div>
        </div>
      </div>

      <div class="boi-dropdown" id="boi-dropdown" hidden></div>
    `;
  }

  showMenu(name, anchor) {
    const dropdown = this.querySelector('#boi-dropdown');
    const items = this.menus()[name];
    if (!dropdown || !items) return;

    this.openMenu = name;
    dropdown.hidden = false;
    dropdown.style.left = `${anchor.offsetLeft}px`;
    dropdown.innerHTML = items.map((item, index) => item.separator
      ? '<div class="boi-dropdown-sep"></div>'
      : `<button type="button" class="boi-dropdown-item" data-index="${index}">
           <span class="boi-dropdown-check">${item.checked ? '•' : ''}</span>
           <span class="boi-dropdown-label">${escapeHtml(item.label)}</span>
           ${item.shortcut ? `<kbd>${escapeHtml(item.shortcut)}</kbd>` : ''}
         </button>`).join('');

    dropdown.querySelectorAll('[data-index]').forEach(button => {
      button.addEventListener('click', () => {
        const item = items[Number(button.dataset.index)];
        this.hideMenu();
        item?.action?.();
      });
    });

    this.querySelectorAll('.boi-menu-btn').forEach(button => {
      button.classList.toggle('is-open', button.dataset.menu === name);
    });
  }

  hideMenu() {
    const dropdown = this.querySelector('#boi-dropdown');
    if (dropdown) dropdown.hidden = true;
    this.openMenu = null;
    this.querySelectorAll('.boi-menu-btn').forEach(button => button.classList.remove('is-open'));
  }

  setupEvents() {
    this.querySelectorAll('.boi-menu-btn').forEach(button => {
      this.listen(button, 'click', (event) => {
        event.stopPropagation();
        if (this.openMenu === button.dataset.menu) this.hideMenu();
        else this.showMenu(button.dataset.menu, button);
      });
      // Com um menu aberto, passar o mouse troca de menu, como num desktop.
      this.listen(button, 'mouseenter', () => {
        if (this.openMenu && this.openMenu !== button.dataset.menu) {
          this.showMenu(button.dataset.menu, button);
        }
      });
    });

    this.listen(document, 'pointerdown', (event) => {
      if (!this.contains(event.target)) this.hideMenu();
    });
    this.listen(document, 'keydown', (event) => {
      if (event.key === 'Escape') this.hideMenu();
    });

    this.listen(this.querySelector('#boi-theme'), 'click', () => {
      boitataState.set('theme', boitataState.get('theme') === 'dark' ? 'light' : 'dark');
    });
    this.listen(this.querySelector('#boi-toggle-panels'), 'click', () => boitataState.toggle('panelsOpen'));

    this.querySelectorAll('[data-window]').forEach(button => {
      this.listen(button, 'click', () => globalEventBus.emit('boitata:window', button.dataset.window));
    });

    boitataState.subscribe('panelsOpen', ({ value }) => {
      this.querySelector('#boi-toggle-panels')?.classList.toggle('is-active', value);
    });
    this.querySelector('#boi-toggle-panels')?.classList.toggle('is-active', boitataState.get('panelsOpen'));
  }
}

if (!customElements.get('boitata-menu-bar')) {
  customElements.define('boitata-menu-bar', BoitataMenuBar);
}
