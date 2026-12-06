/**
 * Uirapuru — <uirapuru-view>
 *
 * A área central: início, busca, biblioteca, álbum, artista, playlist e
 * curtidas. Uma tela por rota, compartilhando os mesmos blocos (cartão de
 * capa, cabeçalho grande e lista de faixas).
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml, pluralize, formatDuration, formatDurationLong } from '../../../../paje-ui/js/core/format.js';
import { uirapuruState } from '../services/UirapuruState.js';
import { musicLibrary } from '../services/MusicLibrary.js';
import { player } from '../services/PlayerEngine.js';
import { coverMarkup, backdropStyle } from '../services/Covers.js';

export class UirapuruView extends PajeElement {
  constructor() {
    super();
    /** Faixas da tela atual — o contexto padrão (herói, "tocar tudo"). */
    this.tracks = [];
    this.context = '';
    /**
     * Uma tela pode ter várias listas (o início tem duas). Cada lista guarda
     * o próprio contexto para que a fila nasça do bloco em que se clicou.
     * @type {Map<string, {tracks: Array<object>, context: string}>}
     */
    this.lists = new Map();
    this.listSeq = 0;
  }

  /** Registra uma lista e devolve o id usado no data-list. */
  registerList(tracks, context) {
    const id = `l${this.listSeq += 1}`;
    this.lists.set(id, { tracks, context });
    return id;
  }

  /** Contexto do bloco clicado, com a tela inteira como reserva. */
  listFor(element) {
    const host = element?.closest('[data-list]');
    return this.lists.get(host?.dataset.list) || { tracks: this.tracks, context: this.context };
  }

  render() {
    this.innerHTML = '<div class="uira-view" id="uira-view"></div>';
  }

  /* ------------------------------ roteamento ------------------------------ */

  async draw() {
    const host = this.querySelector('#uira-view');
    if (!host) return;

    const route = uirapuruState.get('route');
    host.scrollTop = 0;
    this.lists.clear();

    switch (route.name) {
      case 'search': return this.drawSearch(host);
      case 'library': return this.drawLibrary(host);
      case 'album': return this.drawAlbum(host, route.id);
      case 'playlist': return this.drawPlaylist(host, route.id);
      case 'artist': return this.drawArtist(host, route.id);
      case 'liked': return this.drawLiked(host);
      default: return this.drawHome(host);
    }
  }

  /* -------------------------------- telas -------------------------------- */

  async drawHome(host) {
    const [recent, most, albums] = await Promise.all([
      musicLibrary.recentlyPlayed(6),
      musicLibrary.mostPlayed(6),
      musicLibrary.albums()
    ]);

    this.tracks = recent;
    this.context = 'Tocadas recentemente';

    host.innerHTML = `
      <header class="uira-greeting">
        <h1>${this.greeting()}</h1>
        <p>O Uirapuru separou o que você mais ouviu no pajeWorkspace.</p>
      </header>

      ${recent.length ? `
        <section class="uira-section">
          <div class="uira-section-head"><h2>Continuar ouvindo</h2></div>
          <div class="uira-shortcuts" data-list="${this.registerList(recent, 'Tocadas recentemente')}">
            ${recent.slice(0, 6).map(track => `
              <button type="button" class="uira-shortcut" data-play-track="${track.id}">
                <span class="uira-cover is-sm">${coverMarkup(track, track.albumTitle)}</span>
                <span class="uira-shortcut-title">${escapeHtml(track.title)}</span>
                <span class="uira-shortcut-play"><paje-symbol name="play-fill" size="14"></paje-symbol></span>
              </button>
            `).join('')}
          </div>
        </section>
      ` : ''}

      ${most.length ? `
        <section class="uira-section">
          <div class="uira-section-head"><h2>Suas mais tocadas</h2></div>
          ${this.trackListMarkup(most, { showAlbum: true, numbered: false, context: 'Suas mais tocadas' })}
        </section>
      ` : ''}

      <section class="uira-section">
        <div class="uira-section-head">
          <h2>Álbuns na biblioteca</h2>
          <button type="button" class="uira-link" data-go="library">ver tudo</button>
        </div>
        ${this.cardGridMarkup(albums.map(album => ({
          id: album.id,
          kind: 'album',
          title: album.title,
          subtitle: `${album.year} · ${album.artistName}`,
          item: album
        })))}
      </section>
    `;
  }

  async drawSearch(host) {
    const query = uirapuruState.get('query');
    const results = await musicLibrary.search(query);

    this.tracks = results.tracks;
    this.context = `Busca · ${query}`;

    if (query.trim().length < 2) {
      const albums = await musicLibrary.albums();
      host.innerHTML = `
        <header class="uira-greeting"><h1>Buscar</h1><p>Procure por faixa, álbum ou artista.</p></header>
        <section class="uira-section">
          <div class="uira-section-head"><h2>Navegar por álbum</h2></div>
          ${this.cardGridMarkup(albums.map(album => ({
            id: album.id, kind: 'album', title: album.title,
            subtitle: album.artistName, item: album
          })))}
        </section>
      `;
      return;
    }

    const total = results.tracks.length + results.albums.length + results.artists.length + results.playlists.length;

    host.innerHTML = `
      <header class="uira-greeting">
        <h1>Resultados</h1>
        <p>${pluralize(total, 'resultado', 'resultados')} para <strong>${escapeHtml(query)}</strong></p>
      </header>

      ${results.tracks.length ? `
        <section class="uira-section">
          <div class="uira-section-head"><h2>Faixas</h2></div>
          ${this.trackListMarkup(results.tracks, { showAlbum: true, numbered: false, context: `Busca · ${query}` })}
        </section>
      ` : ''}

      ${results.albums.length ? `
        <section class="uira-section">
          <div class="uira-section-head"><h2>Álbuns</h2></div>
          ${this.cardGridMarkup(results.albums.map(album => ({
            id: album.id, kind: 'album', title: album.title, subtitle: album.artistName, item: album
          })))}
        </section>
      ` : ''}

      ${results.artists.length ? `
        <section class="uira-section">
          <div class="uira-section-head"><h2>Artistas</h2></div>
          ${this.cardGridMarkup(results.artists.map(artist => ({
            id: artist.id, kind: 'artist', title: artist.name,
            subtitle: pluralize(artist.albumCount, 'álbum', 'álbuns'), item: artist, round: true
          })))}
        </section>
      ` : ''}

      ${!total ? '<p class="uira-empty">Nada encontrado. Tente outro termo.</p>' : ''}
    `;
  }

  async drawLibrary(host) {
    const [albums, artists] = await Promise.all([musicLibrary.albums(), musicLibrary.artists()]);
    const layout = uirapuruState.get('libraryLayout');

    host.innerHTML = `
      <header class="uira-greeting">
        <h1>Sua biblioteca</h1>
        <div class="uira-layout-toggle">
          <button type="button" class="uira-chip ${layout === 'grid' ? 'is-active' : ''}" data-layout="grid">
            <paje-symbol name="view-grid" size="14"></paje-symbol> Grade
          </button>
          <button type="button" class="uira-chip ${layout === 'list' ? 'is-active' : ''}" data-layout="list">
            <paje-symbol name="view-list" size="14"></paje-symbol> Lista
          </button>
        </div>
      </header>

      <section class="uira-section">
        <div class="uira-section-head"><h2>Álbuns</h2></div>
        ${layout === 'grid'
          ? this.cardGridMarkup(albums.map(album => ({
              id: album.id, kind: 'album', title: album.title,
              subtitle: `${album.year} · ${album.artistName}`, item: album
            })))
          : `<div class="uira-album-list">${albums.map(album => `
              <button type="button" class="uira-album-row" data-open="album:${album.id}">
                <span class="uira-cover is-xs">${coverMarkup(album, album.title)}</span>
                <span class="uira-album-row-title">
                  <strong>${escapeHtml(album.title)}</strong>
                  <span>${escapeHtml(album.artistName)}</span>
                </span>
                <span class="uira-album-row-meta">${pluralize(album.trackCount, 'faixa', 'faixas')}</span>
                <span class="uira-album-row-meta">${formatDurationLong(album.duration)}</span>
              </button>
            `).join('')}</div>`}
      </section>

      <section class="uira-section">
        <div class="uira-section-head"><h2>Artistas</h2></div>
        ${this.cardGridMarkup(artists.map(artist => ({
          id: artist.id, kind: 'artist', title: artist.name,
          subtitle: pluralize(artist.albumCount, 'álbum', 'álbuns'), item: artist, round: true
        })))}
      </section>
    `;
  }

  async drawAlbum(host, id) {
    const [album, tracks] = await Promise.all([musicLibrary.album(id), musicLibrary.albumTracks(id)]);
    if (!album) return this.drawHome(host);

    this.tracks = tracks;
    this.context = `Álbum · ${album.title}`;

    host.innerHTML = `
      ${this.heroMarkup({
        item: album,
        kind: 'Álbum',
        title: album.title,
        meta: `${escapeHtml(album.artistName)} · ${album.year} · ${pluralize(album.trackCount, 'faixa', 'faixas')} · ${formatDurationLong(album.duration)}`,
        subtitle: album.genre
      })}
      ${this.trackListMarkup(tracks, { numbered: true })}
    `;
  }

  async drawPlaylist(host, id) {
    const [playlist, tracks] = await Promise.all([musicLibrary.playlist(id), musicLibrary.playlistTracks(id)]);
    if (!playlist) return this.drawHome(host);

    this.tracks = tracks;
    this.context = `Playlist · ${playlist.name}`;

    host.innerHTML = `
      ${this.heroMarkup({
        item: playlist,
        kind: 'Playlist',
        title: playlist.name,
        meta: `${pluralize(playlist.trackCount, 'faixa', 'faixas')} · ${formatDurationLong(playlist.duration)}`,
        subtitle: playlist.description
      })}
      ${this.trackListMarkup(tracks, { numbered: true, showAlbum: true })}
    `;
  }

  async drawLiked(host) {
    const tracks = await musicLibrary.liked();
    this.tracks = tracks;
    this.context = 'Curtidas';

    host.innerHTML = `
      ${this.heroMarkup({
        item: { seed: 'curtidas' },
        kind: 'Coleção',
        title: 'Curtidas',
        meta: pluralize(tracks.length, 'faixa', 'faixas'),
        subtitle: 'Tudo o que você marcou com o coração',
        icon: 'heart-fill'
      })}
      ${tracks.length
        ? this.trackListMarkup(tracks, { numbered: true, showAlbum: true })
        : '<p class="uira-empty">Nenhuma faixa curtida ainda. Toque no coração de uma faixa.</p>'}
    `;
  }

  async drawArtist(host, id) {
    const artists = await musicLibrary.artists();
    const artist = artists.find(item => item.id === id);
    if (!artist) return this.drawHome(host);

    const albums = await musicLibrary.artistAlbums(id);
    const tracks = (await Promise.all(albums.map(album => musicLibrary.albumTracks(album.id)))).flat();

    this.tracks = tracks;
    this.context = `Artista · ${artist.name}`;

    host.innerHTML = `
      ${this.heroMarkup({
        item: artist,
        kind: 'Artista',
        title: artist.name,
        meta: `${pluralize(albums.length, 'álbum', 'álbuns')} · ${pluralize(tracks.length, 'faixa', 'faixas')}`,
        subtitle: artist.bio,
        round: true
      })}

      <section class="uira-section">
        <div class="uira-section-head"><h2>Álbuns</h2></div>
        ${this.cardGridMarkup(albums.map(album => ({
          id: album.id, kind: 'album', title: album.title,
          subtitle: `${album.year}`, item: album
        })))}
      </section>
    `;
  }

  /* -------------------------------- blocos -------------------------------- */

  greeting() {
    const hour = new Date().getHours();
    if (hour < 6) return 'Boa madrugada';
    if (hour < 12) return 'Bom dia';
    if (hour < 19) return 'Boa tarde';
    return 'Boa noite';
  }

  /** Cabeçalho grande, iluminado pela própria capa. */
  heroMarkup({ item, kind, title, meta, subtitle, round = false, icon = null }) {
    return `
      <header class="uira-hero">
        <div class="uira-hero-glow" style="${backdropStyle(item)}"></div>
        <div class="uira-hero-body">
          <div class="uira-cover is-hero ${round ? 'is-round' : ''}">
            ${icon
              ? `<div class="uira-cover-art is-generated" style="--h: 12deg"><paje-symbol name="${icon}" size="64"></paje-symbol></div>`
              : coverMarkup(item, title)}
          </div>
          <div class="uira-hero-text">
            <span class="uira-hero-kind">${escapeHtml(kind)}</span>
            <h1>${escapeHtml(title)}</h1>
            ${subtitle ? `<p class="uira-hero-subtitle">${escapeHtml(subtitle)}</p>` : ''}
            <p class="uira-hero-meta">${meta}</p>
            <div class="uira-hero-actions">
              <button type="button" class="uira-play-big" data-play-context>
                <paje-symbol name="play-fill" size="20"></paje-symbol>
              </button>
              <button type="button" class="uira-ghost-btn" data-shuffle-context title="Tocar embaralhado">
                <paje-symbol name="shuffle" size="17"></paje-symbol>
              </button>
              <button type="button" class="uira-ghost-btn" data-enqueue-context title="Adicionar à fila">
                <paje-symbol name="queue" size="17"></paje-symbol>
              </button>
            </div>
          </div>
        </div>
      </header>
    `;
  }

  cardGridMarkup(cards) {
    return `
      <div class="uira-cards">
        ${cards.map(card => `
          <article class="uira-card" data-open="${card.kind}:${card.id}" tabindex="0">
            <div class="uira-cover is-card ${card.round ? 'is-round' : ''}">
              ${coverMarkup(card.item, card.title)}
              <button type="button" class="uira-card-play" data-play-${card.kind}="${card.id}" title="Tocar">
                <paje-symbol name="play-fill" size="16"></paje-symbol>
              </button>
            </div>
            <h3>${escapeHtml(card.title)}</h3>
            <p>${escapeHtml(card.subtitle)}</p>
          </article>
        `).join('')}
      </div>
    `;
  }

  /**
   * Lista de faixas. A faixa em reprodução recebe o indicador animado e o
   * número dá lugar ao botão de tocar no hover.
   */
  trackListMarkup(tracks, { numbered = true, showAlbum = false, context = null } = {}) {
    const currentId = player.current?.id;
    const listId = this.registerList(tracks, context || this.context);

    return `
      <div class="uira-tracks ${showAlbum ? 'with-album' : ''}" data-list="${listId}">
        <div class="uira-track-head">
          <span>#</span>
          <span>Título</span>
          ${showAlbum ? '<span>Álbum</span>' : ''}
          <span></span>
          <span><paje-symbol name="clock" size="14"></paje-symbol></span>
        </div>

        ${tracks.map((track, index) => `
          <div class="uira-track ${track.id === currentId ? 'is-current' : ''}"
               data-track="${track.id}" tabindex="0">
            <span class="uira-track-index">
              <span class="uira-track-number">${numbered ? index + 1 : ''}</span>
              ${track.id === currentId && player.playing
                ? '<span class="uira-equalizer" aria-label="Tocando"><i></i><i></i><i></i></span>'
                : ''}
              <button type="button" class="uira-track-play" data-play-track="${track.id}" title="Tocar">
                <paje-symbol name="play-fill" size="12"></paje-symbol>
              </button>
            </span>

            <span class="uira-track-title">
              ${!numbered ? `<span class="uira-cover is-xs">${coverMarkup(track, track.albumTitle)}</span>` : ''}
              <span class="uira-track-names">
                <strong>${escapeHtml(track.title)}</strong>
                <button type="button" class="uira-track-artist" data-open="artist:${track.artistId}">${escapeHtml(track.artistName)}</button>
              </span>
            </span>

            ${showAlbum ? `<button type="button" class="uira-track-album" data-open="album:${track.albumId}">${escapeHtml(track.albumTitle)}</button>` : ''}

            <button type="button" class="uira-track-like ${track.liked ? 'is-liked' : ''}" data-like="${track.id}"
                    title="${track.liked ? 'Remover das curtidas' : 'Curtir'}">
              <paje-symbol name="${track.liked ? 'heart-fill' : 'heart'}" size="15"></paje-symbol>
            </button>

            <span class="uira-track-duration">${formatDuration(track.duration)}</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  /* ------------------------------- eventos ------------------------------- */

  setupEvents() {
    this.listen(this, 'click', (event) => {
      const open = event.target.closest('[data-open]');
      if (open) {
        const [kind, id] = open.dataset.open.split(':');
        return uirapuruState.go(kind, id);
      }

      const go = event.target.closest('[data-go]');
      if (go) return uirapuruState.go(go.dataset.go);

      const layout = event.target.closest('[data-layout]');
      if (layout) return uirapuruState.set('libraryLayout', layout.dataset.layout);

      const playTrack = event.target.closest('[data-play-track]');
      if (playTrack) {
        const list = this.listFor(playTrack);
        const track = list.tracks.find(item => item.id === playTrack.dataset.playTrack);
        if (track) globalEventBus.emit('uirapuru:play', { track, queue: list.tracks, context: list.context });
        return;
      }

      const playAlbum = event.target.closest('[data-play-album]');
      if (playAlbum) return globalEventBus.emit('uirapuru:play-album', { id: playAlbum.dataset.playAlbum });

      const playArtist = event.target.closest('[data-play-artist]');
      if (playArtist) return globalEventBus.emit('uirapuru:play-artist', { id: playArtist.dataset.playArtist });

      if (event.target.closest('[data-play-context]')) {
        return globalEventBus.emit('uirapuru:play-list', { tracks: this.tracks, context: this.context });
      }
      if (event.target.closest('[data-shuffle-context]')) {
        return globalEventBus.emit('uirapuru:play-list', { tracks: this.tracks, context: this.context, shuffle: true });
      }
      if (event.target.closest('[data-enqueue-context]')) {
        return globalEventBus.emit('uirapuru:enqueue', { tracks: this.tracks });
      }

      const like = event.target.closest('[data-like]');
      if (like) return globalEventBus.emit('uirapuru:like', { id: like.dataset.like });
    });

    // Duplo clique em qualquer ponto da linha também toca.
    this.listen(this, 'dblclick', (event) => {
      const row = event.target.closest('[data-track]');
      if (!row) return;

      const list = this.listFor(row);
      const track = list.tracks.find(item => item.id === row.dataset.track);
      if (track) globalEventBus.emit('uirapuru:play', { track, queue: list.tracks, context: list.context });
    });

    uirapuruState.subscribe('route', () => this.draw());
    uirapuruState.subscribe('query', () => {
      if (uirapuruState.get('route').name === 'search') this.draw();
    });
    uirapuruState.subscribe('libraryLayout', () => {
      if (uirapuruState.get('route').name === 'library') this.draw();
    });

    globalEventBus.on('uirapuru:library-changed', () => this.draw());
    globalEventBus.on('player:state', ({ reason }) => {
      if (reason === 'state') this.syncPlayingRow();
    });

    this.draw();
  }

  /** Atualiza só a linha em reprodução, sem redesenhar a tela inteira. */
  syncPlayingRow() {
    const currentId = player.current?.id;

    this.querySelectorAll('.uira-track').forEach(row => {
      const isCurrent = row.dataset.track === currentId;
      row.classList.toggle('is-current', isCurrent);

      const existing = row.querySelector('.uira-equalizer');
      if (isCurrent && player.playing && !existing) {
        row.querySelector('.uira-track-index')
          ?.insertAdjacentHTML('beforeend', '<span class="uira-equalizer" aria-label="Tocando"><i></i><i></i><i></i></span>');
      } else if ((!isCurrent || !player.playing) && existing) {
        existing.remove();
      }
    });
  }
}

if (!customElements.get('uirapuru-view')) {
  customElements.define('uirapuru-view', UirapuruView);
}
