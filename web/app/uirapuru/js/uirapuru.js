/**
 * Uirapuru — Módulo principal
 *
 * Player de música do Saci OS. Segue a mesma arquitetura do Saci: Web
 * Components sobre o design system Pajé UI, comunicação por EventBus e uma
 * camada de dados assíncrona pronta para o backend FastAPI.
 */

import { globalEventBus } from '../../../paje-ui/js/core/EventBus.js';
import { PajeToast } from '../../../paje-ui/js/components/PajeToast.js';
import '../../../paje-ui/js/components/PajeSymbol.js';
import { pluralize } from '../../../paje-ui/js/core/format.js';

import { uirapuruState } from './services/UirapuruState.js';
import { musicLibrary } from './services/MusicLibrary.js';
import { player } from './services/PlayerEngine.js';

import './components/UirapuruMark.js';
import './components/UirapuruTitlebar.js';
import './components/UirapuruSidebar.js';
import './components/UirapuruView.js';
import './components/UirapuruNowPlaying.js';
import './components/UirapuruPlayerBar.js';

export class UirapuruApp {
  constructor() {
    this.root = document.querySelector('.uira-app-window');

    this.restorePreferences();
    this.bindPlayback();
    this.bindLibrary();
    this.bindLayout();
    this.bindShortcuts();

    this.applyTheme();
    this.applyLayout();
  }

  /** O player nasce com o volume e os modos da sessão anterior. */
  restorePreferences() {
    player.volume = uirapuruState.get('volume');
    player.shuffle = uirapuruState.get('shuffle');
    player.repeat = uirapuruState.get('repeat');
  }

  /* ------------------------------ reprodução ------------------------------ */

  bindPlayback() {
    globalEventBus.on('uirapuru:play', ({ track, queue, context }) => {
      player.play(track, queue, context);
    });

    globalEventBus.on('uirapuru:play-list', ({ tracks, context, shuffle }) => {
      if (!tracks?.length) return;

      if (shuffle && !player.shuffle) {
        player.shuffle = true;
        uirapuruState.set('shuffle', true);
      }
      player.playAll(tracks, context);
    });

    globalEventBus.on('uirapuru:play-album', async ({ id }) => {
      const [album, tracks] = await Promise.all([musicLibrary.album(id), musicLibrary.albumTracks(id)]);
      if (tracks.length) player.playAll(tracks, `Álbum · ${album.title}`);
    });

    globalEventBus.on('uirapuru:play-artist', async ({ id }) => {
      const albums = await musicLibrary.artistAlbums(id);
      const tracks = (await Promise.all(albums.map(album => musicLibrary.albumTracks(album.id)))).flat();
      const artists = await musicLibrary.artists();
      const artist = artists.find(item => item.id === id);
      if (tracks.length) player.playAll(tracks, `Artista · ${artist?.name || ''}`);
    });

    globalEventBus.on('uirapuru:enqueue', ({ tracks }) => {
      if (!tracks?.length) return;

      // Sem nada tocando, "adicionar à fila" vira "tocar".
      if (!player.current) {
        player.playAll(tracks, 'Fila');
      } else {
        player.enqueue(tracks);
      }
      PajeToast.show({
        type: 'success',
        title: 'Adicionado à fila',
        message: pluralize(tracks.length, 'faixa', 'faixas')
      });
    });
  }

  /* ------------------------------- biblioteca ------------------------------- */

  bindLibrary() {
    globalEventBus.on('uirapuru:like', async ({ id }) => {
      const liked = await musicLibrary.toggleLike(id);

      // A faixa vive em três lugares (tela, fila e barra): atualiza os três.
      const patch = (track) => { if (track?.id === id) track.liked = liked; };
      player.queue.forEach(patch);
      player.sourceQueue.forEach(patch);

      globalEventBus.emit('uirapuru:library-changed');
    });

    globalEventBus.on('uirapuru:new-playlist', () => {
      PajeToast.show({
        type: 'info',
        title: 'Criar playlist',
        message: 'A edição de playlists chega junto com o backend.'
      });
    });

    globalEventBus.on('uirapuru:devices', () => {
      PajeToast.show({
        type: 'info',
        title: 'Saída de áudio',
        message: 'A troca de dispositivo será feita pelo painel do Saci OS.'
      });
    });
  }

  /* --------------------------------- layout --------------------------------- */

  applyTheme() {
    document.documentElement.setAttribute('data-theme', uirapuruState.get('theme'));
  }

  applyLayout() {
    if (!this.root) return;
    this.root.classList.toggle('is-np-hidden', !uirapuruState.get('nowPlayingOpen'));
    this.root.classList.toggle('is-sidebar-hidden', !uirapuruState.get('sidebarOpen'));
  }

  bindLayout() {
    uirapuruState.subscribe('theme', () => this.applyTheme());
    uirapuruState.subscribe('nowPlayingOpen', () => this.applyLayout());
    uirapuruState.subscribe('sidebarOpen', () => this.applyLayout());

    globalEventBus.on('uirapuru:window', (action) => {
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
  }

  /* -------------------------------- atalhos -------------------------------- */

  bindShortcuts() {
    window.addEventListener('keydown', (event) => {
      const target = event.target;
      const typing = target instanceof HTMLElement
        && (target.matches('input, textarea, select') || target.isContentEditable);

      const ctrl = event.ctrlKey || event.metaKey;

      if (ctrl && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        return globalEventBus.emit('uirapuru:focus-search');
      }
      if (event.key === 'F9') {
        event.preventDefault();
        return uirapuruState.toggle('sidebarOpen');
      }
      if (event.key === 'F7') {
        event.preventDefault();
        return uirapuruState.toggle('nowPlayingOpen');
      }

      if (typing) return;

      switch (event.key) {
        case ' ':
          event.preventDefault();
          return player.toggle();
        case 'ArrowRight':
          if (ctrl) { event.preventDefault(); return player.next(); }
          event.preventDefault();
          return player.seek(player.position + 5);
        case 'ArrowLeft':
          if (ctrl) { event.preventDefault(); return player.previous(); }
          event.preventDefault();
          return player.seek(player.position - 5);
        case 'ArrowUp':
          event.preventDefault();
          return player.setVolume(player.volume + 0.05);
        case 'ArrowDown':
          event.preventDefault();
          return player.setVolume(player.volume - 0.05);
        case 's':
          player.toggleShuffle();
          return uirapuruState.set('shuffle', player.shuffle);
        case 'r':
          player.cycleRepeat();
          return uirapuruState.set('repeat', player.repeat);
        case 'm':
          return player.toggleMute();
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.uirapuruApp = new UirapuruApp();
});

if (new URLSearchParams(location.search).get('arquivo') === '1') {
  window.addEventListener('message', function openFile(event) {
    if (event.origin !== location.origin || event.source !== parent || event.data?.type !== 'paje:arquivo') return;
    const file = event.data.file;
    if (!(file instanceof File) || !file.type.startsWith('audio/')) return;
    window.removeEventListener('message', openFile);
    const main = document.createElement('main');
    main.style.cssText = 'display:grid;align-content:center;gap:16px;height:100%;padding:20px;box-sizing:border-box';
    const title = document.createElement('h2'); title.textContent = file.name;
    const player = document.createElement('audio');
    const url = URL.createObjectURL(file);
    player.controls = true; player.preload = 'auto'; player.src = url;
    player.style.cssText = 'width:100%;max-height:52vh';
    main.append(title, player); document.body.replaceChildren(main);
    window.addEventListener('pagehide', () => URL.revokeObjectURL(url), {once:true});
  });
}
