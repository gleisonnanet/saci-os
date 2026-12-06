/**
 * Uirapuru — PlayerEngine
 *
 * Estado de reprodução: fila, faixa corrente, posição, volume, aleatório e
 * repetição. É o único lugar que sabe tocar — as telas apenas pedem e ouvem.
 *
 * O transporte é trocável. Faixas com arquivo (`src`) usam o elemento <audio>;
 * sem arquivo, o transporte simulado avança o tempo, o que mantém a interface
 * inteira exercitável enquanto o backend não serve o áudio.
 */

import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { musicLibrary } from './MusicLibrary.js';

const TICK_MS = 250;

/** Avança o tempo sem áudio — a fase visual do app. */
class SimulatedTransport {
  constructor({ onTick, onEnded }) {
    this.onTick = onTick;
    this.onEnded = onEnded;
    this.position = 0;
    this.duration = 0;
    this.timer = null;
  }

  load(track) {
    this.stopTimer();
    this.position = 0;
    this.duration = track?.duration || 0;
  }

  play() {
    this.stopTimer();
    this.timer = setInterval(() => {
      this.position += TICK_MS / 1000;
      if (this.position >= this.duration) {
        this.position = this.duration;
        this.stopTimer();
        this.onEnded();
        return;
      }
      this.onTick(this.position);
    }, TICK_MS);
  }

  pause() {
    this.stopTimer();
  }

  seek(seconds) {
    this.position = Math.max(0, Math.min(this.duration, seconds));
    this.onTick(this.position);
  }

  setVolume() {
    /* sem áudio real não há o que ajustar */
  }

  stopTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  dispose() {
    this.stopTimer();
  }
}

/** Transporte real, usado assim que as faixas tiverem arquivo. */
class AudioTransport {
  constructor({ onTick, onEnded }) {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.audio.addEventListener('timeupdate', () => onTick(this.audio.currentTime));
    this.audio.addEventListener('ended', onEnded);
  }

  get position() {
    return this.audio.currentTime;
  }

  get duration() {
    return this.audio.duration || 0;
  }

  load(track) {
    this.audio.src = track.src;
    this.audio.load();
  }

  play() {
    return this.audio.play().catch(() => {});
  }

  pause() {
    this.audio.pause();
  }

  seek(seconds) {
    this.audio.currentTime = seconds;
  }

  setVolume(volume) {
    this.audio.volume = volume;
  }

  dispose() {
    this.audio.pause();
    this.audio.src = '';
  }
}

export class PlayerEngine {
  constructor(library = musicLibrary) {
    this.library = library;

    /** @type {Array<object>} Fila em ordem de execução. */
    this.queue = [];
    /** Ordem original, preservada para desligar o aleatório. */
    this.sourceQueue = [];
    this.index = -1;
    this.playing = false;
    this.position = 0;
    this.volume = 0.8;
    this.muted = false;
    this.shuffle = false;
    /** 'off' | 'all' | 'one' */
    this.repeat = 'off';
    /** Rótulo de onde a fila veio ("Álbum · Canto da Mata"). */
    this.context = '';

    this.transport = null;
  }

  get current() {
    return this.queue[this.index] || null;
  }

  get duration() {
    return this.current?.duration || 0;
  }

  get progress() {
    return this.duration ? Math.min(1, this.position / this.duration) : 0;
  }

  /* ------------------------------ transporte ------------------------------ */

  buildTransport(track) {
    this.transport?.dispose();

    const handlers = {
      onTick: (position) => {
        this.position = position;
        this.emit('tick');
      },
      onEnded: () => this.handleEnded()
    };

    this.transport = track?.src ? new AudioTransport(handlers) : new SimulatedTransport(handlers);
    this.transport.setVolume(this.muted ? 0 : this.volume);
  }

  handleEnded() {
    if (this.repeat === 'one') {
      this.seek(0);
      this.transport.play();
      return;
    }

    const isLast = this.index >= this.queue.length - 1;
    if (isLast && this.repeat !== 'all') {
      this.playing = false;
      this.emit('state');
      return;
    }
    this.next();
  }

  /* -------------------------------- ações -------------------------------- */

  /**
   * Toca uma faixa dentro de um contexto (álbum, playlist, resultado de busca).
   * @param {object} track
   * @param {Array<object>} [queue] Contexto completo; padrão é só a faixa.
   * @param {string} [context] Rótulo exibido no player.
   */
  play(track, queue = null, context = '') {
    const list = queue?.length ? queue : [track];
    this.sourceQueue = [...list];
    this.queue = this.shuffle ? this.shuffled(list, track) : [...list];
    this.index = Math.max(0, this.queue.findIndex(item => item.id === track.id));
    if (context) this.context = context;

    this.start();
  }

  /** Toca a fila inteira a partir da primeira faixa. */
  playAll(list, context = '') {
    if (!list?.length) return;
    this.play(list[0], list, context);
  }

  start() {
    const track = this.current;
    if (!track) return;

    this.buildTransport(track);
    this.transport.load(track);
    this.position = 0;
    this.playing = true;
    this.transport.play();

    this.library.markPlayed(track.id);
    this.updateMediaSession();
    this.emit('state');
  }

  toggle() {
    if (!this.current) return;

    this.playing = !this.playing;
    if (this.playing) {
      this.transport.play();
    } else {
      this.transport.pause();
    }
    this.updateMediaSession();
    this.emit('state');
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    this.transport?.pause();
    this.emit('state');
  }

  next() {
    if (!this.queue.length) return;

    if (this.index >= this.queue.length - 1) {
      if (this.repeat !== 'all') return;
      this.index = 0;
    } else {
      this.index += 1;
    }
    this.start();
  }

  previous() {
    if (!this.queue.length) return;

    // Como em qualquer player: depois de 3 s, "anterior" reinicia a faixa.
    if (this.position > 3) {
      this.seek(0);
      return;
    }
    this.index = this.index > 0 ? this.index - 1 : this.queue.length - 1;
    this.start();
  }

  /** Salta para uma posição específica da fila. */
  jumpTo(trackId) {
    const index = this.queue.findIndex(track => track.id === trackId);
    if (index === -1) return;
    this.index = index;
    this.start();
  }

  seek(seconds) {
    if (!this.transport) return;
    this.transport.seek(seconds);
    this.position = seconds;
    this.emit('tick');
  }

  seekRatio(ratio) {
    this.seek(Math.max(0, Math.min(1, ratio)) * this.duration);
  }

  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = false;
    this.transport?.setVolume(this.volume);
    this.emit('state');
  }

  toggleMute() {
    this.muted = !this.muted;
    this.transport?.setVolume(this.muted ? 0 : this.volume);
    this.emit('state');
  }

  toggleShuffle() {
    this.shuffle = !this.shuffle;

    if (this.shuffle) {
      this.queue = this.shuffled(this.sourceQueue, this.current);
    } else {
      this.queue = [...this.sourceQueue];
    }
    this.index = Math.max(0, this.queue.findIndex(track => track.id === this.current?.id));
    this.emit('state');
  }

  cycleRepeat() {
    const order = ['off', 'all', 'one'];
    this.repeat = order[(order.indexOf(this.repeat) + 1) % order.length];
    this.emit('state');
  }

  /** Embaralha mantendo a faixa atual à frente. */
  shuffled(list, current) {
    const rest = list.filter(track => track.id !== current?.id);
    for (let i = rest.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    return current ? [current, ...rest] : rest;
  }

  /** Adiciona ao fim da fila sem interromper o que toca. */
  enqueue(tracks) {
    const list = Array.isArray(tracks) ? tracks : [tracks];
    this.queue.push(...list);
    this.sourceQueue.push(...list);
    this.emit('state');
  }

  removeFromQueue(trackId) {
    const index = this.queue.findIndex(track => track.id === trackId);
    if (index === -1 || index === this.index) return;

    this.queue.splice(index, 1);
    this.sourceQueue = this.sourceQueue.filter(track => track.id !== trackId);
    if (index < this.index) this.index -= 1;
    this.emit('state');
  }

  /* --------------------------- integração do SO --------------------------- */

  /**
   * Publica a faixa no MediaSession: é o que faz as teclas multimídia e o
   * painel do sistema controlarem o Uirapuru.
   */
  updateMediaSession() {
    if (!('mediaSession' in navigator)) return;

    const track = this.current;
    if (!track) return;

    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artistName,
      album: track.albumTitle,
      artwork: track.cover ? [{ src: new URL(track.cover, location.href).href, sizes: '512x512', type: 'image/png' }] : []
    });
    navigator.mediaSession.playbackState = this.playing ? 'playing' : 'paused';

    const actions = {
      play: () => { if (!this.playing) this.toggle(); },
      pause: () => { if (this.playing) this.toggle(); },
      previoustrack: () => this.previous(),
      nexttrack: () => this.next()
    };

    Object.entries(actions).forEach(([action, handler]) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        /* ação não suportada neste navegador */
      }
    });
  }

  emit(reason) {
    globalEventBus.emit('player:state', { engine: this, reason });
  }
}

export const player = new PlayerEngine();
