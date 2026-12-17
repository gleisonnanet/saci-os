/**
 * Boitatá — Módulo principal
 *
 * Player de vídeo do Saci OS, no espírito do VLC: transporte completo, lista de
 * reprodução e painéis administrativos. Mesma arquitetura do Saci e do
 * Uirapuru — Web Components sobre o Pajé UI, EventBus e dados assíncronos.
 */

import { globalEventBus } from '../../../paje-ui/js/core/EventBus.js';
import { PajeToast } from '../../../paje-ui/js/components/PajeToast.js';
import '../../../paje-ui/js/components/PajeSymbol.js';

import { boitataState } from './services/BoitataState.js';
import { mediaLibrary } from './services/MediaLibrary.js';
import { playback } from './services/PlaybackEngine.js';

import './components/BoitataMark.js';
import './components/BoitataMenuBar.js';
import './components/BoitataStage.js';
import './components/BoitataPlaylist.js';
import './components/BoitataPanels.js';

export class BoitataApp {
  constructor() {
    this.root = document.querySelector('.boi-app-window');

    this.bindLayout();
    this.bindActions();
    this.bindShortcuts();

    this.applyTheme();
    this.applyLayout();
  }

  /* --------------------------------- layout --------------------------------- */

  applyTheme() {
    document.documentElement.setAttribute('data-theme', boitataState.get('theme'));
  }

  applyLayout() {
    if (!this.root) return;
    this.root.classList.toggle('is-playlist-hidden', !boitataState.get('playlistOpen'));
    this.root.classList.toggle('is-panels-hidden', !boitataState.get('panelsOpen'));
  }

  bindLayout() {
    boitataState.subscribe('theme', () => this.applyTheme());
    boitataState.subscribe('playlistOpen', () => this.applyLayout());
    boitataState.subscribe('panelsOpen', () => this.applyLayout());

    globalEventBus.on('boitata:window', (action) => {
      if (action === 'maximize') {
        this.root?.classList.toggle('is-maximized');
        return;
      }
      PajeToast.show({
        type: 'info',
        title: action === 'minimize' ? 'Minimizar' : 'Fechar',
        message: 'O gerenciador de janelas do Saci OS ainda será conectado.'
      });
    });

    globalEventBus.on('boitata:fullscreen', () => this.toggleFullscreen());
  }

  /** Tela cheia real do navegador; o Saci OS assumirá isso no compositor. */
  async toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await this.root?.requestFullscreen();
      }
    } catch {
      this.root?.classList.toggle('is-maximized');
    }
  }

  /* -------------------------------- ações -------------------------------- */

  bindActions() {
    const pending = {
      file: 'Abrir arquivo',
      folder: 'Abrir pasta',
      network: 'Abrir fluxo de rede',
      subtitle: 'Adicionar legenda'
    };

    globalEventBus.on('boitata:open', (kind) => {
      PajeToast.show({
        type: 'info',
        title: pending[kind] || 'Abrir mídia',
        message: 'A leitura de arquivos reais chega com o backend (ffprobe + ffmpeg).'
      });
    });

    globalEventBus.on('boitata:snapshot', () => {
      PajeToast.show({
        type: 'info',
        title: 'Capturar quadro',
        message: 'O quadro será gravado em ~/Pictures quando o backend servir o vídeo.'
      });
    });

    globalEventBus.on('boitata:reset', async () => {
      await mediaLibrary.reset();
      playback.stop();
      playback.index = -1;
      globalEventBus.emit('boitata:library-changed');
      PajeToast.show({ type: 'success', title: 'Lista restaurada', message: 'As mídias de exemplo voltaram.' });
    });
  }

  /* -------------------------------- atalhos -------------------------------- */

  bindShortcuts() {
    window.addEventListener('keydown', (event) => {
      const target = event.target;
      const typing = target instanceof HTMLElement
        && (target.matches('input, textarea, select') || target.isContentEditable);

      const ctrl = event.ctrlKey || event.metaKey;

      if (ctrl && event.key.toLowerCase() === 'i') {
        event.preventDefault();
        boitataState.set('activePanel', 'info');
        return boitataState.set('panelsOpen', true);
      }
      if (ctrl && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        return boitataState.toggle('playlistOpen');
      }
      if (ctrl && event.key.toLowerCase() === 'p') {
        event.preventDefault();
        return boitataState.toggle('panelsOpen');
      }

      if (typing) return;

      switch (event.key) {
        case ' ':
          event.preventDefault();
          return playback.toggle();
        case 'ArrowRight':
          event.preventDefault();
          playback.seek(playback.position + (event.shiftKey ? 3 : 10));
          return globalEventBus.emit('boitata:osd', event.shiftKey ? '+3 s' : '+10 s');
        case 'ArrowLeft':
          event.preventDefault();
          playback.seek(playback.position - (event.shiftKey ? 3 : 10));
          return globalEventBus.emit('boitata:osd', event.shiftKey ? '−3 s' : '−10 s');
        case 'ArrowUp':
          event.preventDefault();
          playback.setVolume(playback.volume + 0.05);
          return globalEventBus.emit('boitata:osd', `Volume ${Math.round(playback.volume * 100)}%`);
        case 'ArrowDown':
          event.preventDefault();
          playback.setVolume(playback.volume - 0.05);
          return globalEventBus.emit('boitata:osd', `Volume ${Math.round(playback.volume * 100)}%`);
      }

      switch (event.key.toLowerCase()) {
        case 's': return playback.stop();
        case 'f': return this.toggleFullscreen();
        case 'm':
          playback.toggleMute();
          return globalEventBus.emit('boitata:osd', playback.muted ? 'Mudo' : 'Som ativo');
        case 'e': return playback.stepFrame(1);
        case 'l': return playback.markLoop();
        case 'n': return playback.next();
        case 'p': return playback.previous();
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.boitataApp = new BoitataApp();
});

if (new URLSearchParams(location.search).get('arquivo') === '1') {
  window.addEventListener('message', function openFile(event) {
    if (event.origin !== location.origin || event.source !== parent || event.data?.type !== 'paje:arquivo') return;
    const file = event.data.file;
    if (!(file instanceof File) || !file.type.startsWith('video/')) return;
    window.removeEventListener('message', openFile);
    const main = document.createElement('main');
    main.style.cssText = 'display:grid;align-content:center;gap:16px;height:100%;padding:20px;box-sizing:border-box';
    const title = document.createElement('h2'); title.textContent = file.name;
    const player = document.createElement('video');
    const url = URL.createObjectURL(file);
    player.controls = true; player.preload = 'auto'; player.src = url;
    player.style.cssText = 'width:100%;max-height:52vh';
    main.append(title, player); document.body.replaceChildren(main);
    window.addEventListener('pagehide', () => URL.revokeObjectURL(url), {once:true});
  });
}
