/**
 * Boitatá — PlaybackEngine
 *
 * Transporte de vídeo e a telemetria que alimenta o painel de estatísticas.
 *
 * Sem arquivos de vídeo servidos, o transporte avança o tempo e sintetiza
 * números plausíveis de decodificação; quando o backend servir os arquivos, o
 * mesmo contrato passa a ler do elemento <video>.
 */

import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';

const TICK_MS = 250;

export class PlaybackEngine {
  constructor() {
    /** @type {Array<object>} */
    this.playlist = [];
    this.index = -1;
    this.playing = false;
    this.position = 0;
    this.volume = 0.8;
    this.muted = false;
    this.rate = 1;
    /** 'off' | 'all' | 'one' */
    this.repeat = 'off';
    this.random = false;

    /** Laço A→B: pontos em segundos, ou null. */
    this.loopA = null;
    this.loopB = null;

    /** Trilhas selecionadas na mídia atual. */
    this.audioTrack = null;
    this.subtitleTrack = 'sub-pt';
    /** Atrasos de sincronia, em milissegundos. */
    this.audioDelay = 0;
    this.subtitleDelay = 0;

    /** Telemetria exibida no painel de estatísticas. */
    this.stats = this.emptyStats();

    this.timer = null;
  }

  get current() {
    return this.playlist[this.index] || null;
  }

  get duration() {
    return this.current?.duration || 0;
  }

  get progress() {
    return this.duration ? Math.min(1, this.position / this.duration) : 0;
  }

  emptyStats() {
    return {
      decodedVideo: 0,
      decodedAudio: 0,
      displayed: 0,
      lost: 0,
      bitrate: 0,
      audioBitrate: 0,
      buffer: 0,
      demuxed: 0
    };
  }

  /* -------------------------------- ações -------------------------------- */

  load(playlist, index = 0) {
    this.playlist = playlist;
    this.index = Math.max(0, Math.min(playlist.length - 1, index));
    this.openCurrent();
  }

  openCurrent() {
    const media = this.current;
    if (!media) return;

    this.position = 0;
    this.stats = this.emptyStats();
    this.audioTrack = media.audioTracks?.[0]?.id || null;
    this.loopA = null;
    this.loopB = null;

    this.emit('media');
  }

  playMedia(id) {
    const index = this.playlist.findIndex(media => media.id === id);
    if (index === -1) return;

    this.index = index;
    this.openCurrent();
    this.play();
  }

  play() {
    if (!this.current) return;
    this.playing = true;
    this.startTimer();
    this.emit('state');
  }

  pause() {
    this.playing = false;
    this.stopTimer();
    this.emit('state');
  }

  toggle() {
    if (!this.current) return;
    this.playing ? this.pause() : this.play();
  }

  stop() {
    this.playing = false;
    this.stopTimer();
    this.position = 0;
    this.stats = this.emptyStats();
    this.emit('state');
  }

  next() {
    if (!this.playlist.length) return;

    if (this.random) {
      this.index = Math.floor(Math.random() * this.playlist.length);
    } else if (this.index >= this.playlist.length - 1) {
      if (this.repeat !== 'all') return this.stop();
      this.index = 0;
    } else {
      this.index += 1;
    }

    this.openCurrent();
    if (this.playing) this.startTimer();
    this.emit('state');
  }

  previous() {
    if (!this.playlist.length) return;

    // Depois de 3 s, "anterior" reinicia a mídia.
    if (this.position > 3) return this.seek(0);

    this.index = this.index > 0 ? this.index - 1 : this.playlist.length - 1;
    this.openCurrent();
    if (this.playing) this.startTimer();
    this.emit('state');
  }

  seek(seconds) {
    this.position = Math.max(0, Math.min(this.duration, seconds));
    this.emit('tick');
  }

  seekRatio(ratio) {
    this.seek(Math.max(0, Math.min(1, ratio)) * this.duration);
  }

  /** Avanço quadro a quadro, como o botão E do VLC. */
  stepFrame(direction = 1) {
    const step = 1 / (this.current?.fps || 24);
    this.pause();
    this.seek(this.position + step * direction);
  }

  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1.25, volume));
    this.muted = false;
    this.emit('state');
  }

  toggleMute() {
    this.muted = !this.muted;
    this.emit('state');
  }

  setRate(rate) {
    this.rate = Math.max(0.25, Math.min(4, rate));
    this.emit('state');
  }

  cycleRepeat() {
    const order = ['off', 'all', 'one'];
    this.repeat = order[(order.indexOf(this.repeat) + 1) % order.length];
    this.emit('state');
  }

  toggleRandom() {
    this.random = !this.random;
    this.emit('state');
  }

  setTrack(kind, id) {
    if (kind === 'audio') this.audioTrack = id;
    if (kind === 'subtitle') this.subtitleTrack = id;
    this.emit('state');
  }

  setDelay(kind, ms) {
    if (kind === 'audio') this.audioDelay = ms;
    if (kind === 'subtitle') this.subtitleDelay = ms;
    this.emit('state');
  }

  /** Marca A, depois B; a terceira chamada limpa o laço. */
  markLoop() {
    if (this.loopA === null) {
      this.loopA = this.position;
    } else if (this.loopB === null) {
      this.loopB = Math.max(this.position, this.loopA + 1);
    } else {
      this.loopA = null;
      this.loopB = null;
    }
    this.emit('state');
  }

  jumpToChapter(time) {
    this.seek(time);
    if (!this.playing) this.play();
  }

  /** Capítulo que contém a posição atual. */
  get currentChapter() {
    const chapters = this.current?.chapters || [];
    return [...chapters].reverse().find(chapter => this.position >= chapter.time) || chapters[0] || null;
  }

  /* ------------------------------- transporte ------------------------------- */

  startTimer() {
    this.stopTimer();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stopTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  tick() {
    const delta = (TICK_MS / 1000) * this.rate;
    this.position += delta;

    if (this.loopA !== null && this.loopB !== null && this.position >= this.loopB) {
      this.position = this.loopA;
    }

    if (this.position >= this.duration) {
      if (this.repeat === 'one') {
        this.position = 0;
      } else {
        this.position = this.duration;
        this.stopTimer();
        this.playing = false;
        this.emit('state');
        return this.next();
      }
    }

    this.updateStats(delta);
    this.emit('tick');
  }

  /**
   * Telemetria sintética, mas coerente: os quadros decodificados acompanham a
   * taxa da mídia, a taxa de bits oscila e perdas aparecem raramente.
   */
  updateStats(delta) {
    const media = this.current;
    if (!media) return;

    const frames = media.fps * delta;
    this.stats.decodedVideo += frames;
    this.stats.displayed += frames;
    this.stats.decodedAudio += 43 * delta;
    this.stats.demuxed += (media.bitrate / 8) * delta;

    if (Math.random() < 0.04) this.stats.lost += 1;

    const jitter = (Math.random() - 0.5) * media.bitrate * 0.12;
    this.stats.bitrate = Math.max(0, media.bitrate + jitter);
    this.stats.audioBitrate = 384 + (Math.random() - 0.5) * 40;
    this.stats.buffer = Math.min(100, 60 + Math.random() * 40);
  }

  emit(reason) {
    globalEventBus.emit('boitata:playback', { engine: this, reason });
  }
}

export const playback = new PlaybackEngine();
