/**
 * Uirapuru — MusicLibrary
 *
 * Catálogo de artistas, álbuns, faixas e playlists.
 *
 * Mesma estratégia do WorkspaceFS do Saci: a API é assíncrona e fala com um
 * driver. Hoje o driver guarda tudo no localStorage; quando o backend FastAPI
 * existir, basta trocá-lo por HttpDriver — nenhum componente muda.
 */

const LIB_KEY = 'uirapuru_library';
const LIB_VERSION_KEY = 'uirapuru_library_version';
const LIB_VERSION = '1';

/** Capas reais disponíveis no repositório. */
const ART = '../../paje-branding/output/wallpapers/master';

/**
 * Catálogo inicial. As faixas espelham o que existe em pajeWorkspace/Music,
 * para que Saci e Uirapuru contem a mesma história.
 */
function buildSeed() {
  const artists = [
    { id: 'ar-uirapuru', name: 'Uirapuru Coletivo', bio: 'Coletivo de canto eletrônico da floresta.' },
    { id: 'ar-mata', name: 'Mata Elétrica', bio: 'Texturas sintéticas sobre percussão de terreiro.' },
    { id: 'ar-curupira', name: 'Curupira Sound System', bio: 'Bass music com pés virados.' },
    { id: 'ar-tembe', name: 'Ana Tembé', bio: 'Voz e cordas do Baixo Amazonas.' },
    { id: 'ar-iara', name: 'Iara Lopes', bio: 'Canções de rio e de ausência.' },
    { id: 'ar-jurupari', name: 'Jurupari', bio: 'Ritual noturno em sintetizadores modulares.' }
  ];

  const albums = [
    { id: 'al-canto', title: 'Canto da Mata', artistId: 'ar-uirapuru', year: 2026, genre: 'Ambiente tribal', cover: `${ART}/cyber_forest.png` },
    { id: 'al-matriz', title: 'Matriz Amazônica', artistId: 'ar-mata', year: 2025, genre: 'Eletrônico', cover: `${ART}/amazon_matrix.png` },
    { id: 'al-tribal', title: 'Tribal Escuro', artistId: 'ar-curupira', year: 2026, genre: 'Bass', cover: `${ART}/paje_dark_tribal.png` },
    { id: 'al-constelacao', title: 'Constelação Xamânica', artistId: 'ar-tembe', year: 2024, genre: 'MPB experimental', cover: `${ART}/shamanic_constellation.png` },
    { id: 'al-raiz', title: 'Raiz', artistId: 'ar-iara', year: 2023, genre: 'Canção', cover: `${ART}/paje_default.png` },
    // Sem arte própria: o app desenha uma capa a partir da semente.
    { id: 'al-noite', title: 'Noite de Jurupari', artistId: 'ar-jurupari', year: 2026, genre: 'Modular', cover: null, seed: 'noite-jurupari' }
  ];

  const trackTitles = {
    'al-canto': ['Hino Tribo', 'Ambiente Floresta', 'Assobio de Vidro', 'Ramo Alto', 'Chuva Sobre Zinco', 'Canto da Mata'],
    'al-matriz': ['Matriz', 'Igarapé 404', 'Cobre e Cipó', 'Sinal de Fumaça', 'Servidor na Mata', 'Retorno'],
    'al-tribal': ['Pés Virados', 'Fogo Frio', 'Grave de Barro', 'Tapiri', 'Curupira Dub', 'Mata Fechada'],
    'al-constelacao': ['Constelação', 'Estrela Cadente do Tapajós', 'Barco de Papel', 'Xamã', 'Madrugada Clara'],
    'al-raiz': ['Raiz', 'Beira', 'Cheia', 'Vazante', 'Casa de Farinha', 'Volta pra Casa'],
    'al-noite': ['Abertura', 'Máscara', 'Flauta Proibida', 'Vigília', 'Amanhecer Modular']
  };

  const durations = {
    'al-canto': [222, 728, 254, 301, 196, 412],
    'al-matriz': [265, 318, 241, 287, 356, 203],
    'al-tribal': [238, 292, 214, 331, 276, 388],
    'al-constelacao': [284, 247, 199, 362, 305],
    'al-raiz': [231, 268, 294, 212, 255, 336],
    'al-noite': [178, 342, 265, 401, 523]
  };

  const tracks = [];
  albums.forEach(album => {
    trackTitles[album.id].forEach((title, index) => {
      tracks.push({
        id: `tr-${album.id.slice(3)}-${index + 1}`,
        title,
        albumId: album.id,
        artistId: album.artistId,
        number: index + 1,
        duration: durations[album.id][index],
        liked: false,
        plays: 0
      });
    });
  });

  // Alguns favoritos e execuções para a tela inicial não nascer vazia.
  ['tr-canto-1', 'tr-matriz-2', 'tr-constelacao-1', 'tr-raiz-1', 'tr-tribal-3'].forEach(id => {
    const track = tracks.find(item => item.id === id);
    if (track) {
      track.liked = true;
      track.plays = 3 + Math.floor(Math.random() * 20);
    }
  });

  const playlists = [
    {
      id: 'pl-foco',
      name: 'Foco Profundo',
      description: 'Camadas longas para trabalhar sem interrupção.',
      trackIds: ['tr-canto-2', 'tr-noite-4', 'tr-matriz-5', 'tr-canto-6', 'tr-noite-5']
    },
    {
      id: 'pl-ritual',
      name: 'Ritual Noturno',
      description: 'Percussão, grave e fumaça.',
      trackIds: ['tr-tribal-1', 'tr-tribal-5', 'tr-noite-2', 'tr-matriz-4', 'tr-tribal-3', 'tr-noite-3']
    },
    {
      id: 'pl-descoberta',
      name: 'Descoberta da Semana',
      description: 'Seleção do Uirapuru para você.',
      trackIds: ['tr-constelacao-2', 'tr-raiz-3', 'tr-matriz-1', 'tr-canto-3', 'tr-tribal-4', 'tr-raiz-6']
    }
  ];

  return {
    artists,
    albums,
    tracks,
    playlists,
    /** Ids de faixas na ordem em que foram tocadas (mais recente primeiro). */
    history: ['tr-canto-1', 'tr-matriz-2', 'tr-raiz-1', 'tr-constelacao-1', 'tr-tribal-3', 'tr-noite-1']
  };
}

/* ------------------------------------------------------------------ *
 * Drivers
 * ------------------------------------------------------------------ */

export class LocalLibraryDriver {
  constructor() {
    this.ensureSeed();
  }

  ensureSeed() {
    if (localStorage.getItem(LIB_VERSION_KEY) !== LIB_VERSION || !localStorage.getItem(LIB_KEY)) {
      localStorage.setItem(LIB_KEY, JSON.stringify(buildSeed()));
      localStorage.setItem(LIB_VERSION_KEY, LIB_VERSION);
    }
  }

  read() {
    try {
      return JSON.parse(localStorage.getItem(LIB_KEY)) || buildSeed();
    } catch {
      return buildSeed();
    }
  }

  write(data) {
    localStorage.setItem(LIB_KEY, JSON.stringify(data));
  }

  reset() {
    localStorage.removeItem(LIB_KEY);
    localStorage.removeItem(LIB_VERSION_KEY);
    this.ensureSeed();
  }
}

/** Contrato espelhado para quando o catálogo vier do backend. */
export class HttpLibraryDriver {
  constructor(baseUrl = '/api/music') {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async request(endpoint, options = {}) {
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options
    });
    if (!response.ok) throw new Error(`MusicLibrary: ${response.status} em ${endpoint}`);
    return response.json();
  }
}

/* ------------------------------------------------------------------ *
 * Fachada
 * ------------------------------------------------------------------ */

export class MusicLibrary {
  constructor(driver = new LocalLibraryDriver()) {
    this.driver = driver;
  }

  /** Junta artista e álbum à faixa — o formato que a interface consome. */
  hydrate(data, track) {
    if (!track) return null;
    const album = data.albums.find(item => item.id === track.albumId) || null;
    const artist = data.artists.find(item => item.id === track.artistId) || null;

    return {
      ...track,
      album,
      artist,
      albumTitle: album?.title || 'Desconhecido',
      artistName: artist?.name || 'Desconhecido',
      cover: album?.cover || null,
      seed: album?.seed || album?.id || track.id
    };
  }

  async tracks() {
    const data = this.driver.read();
    return data.tracks.map(track => this.hydrate(data, track));
  }

  async track(id) {
    const data = this.driver.read();
    return this.hydrate(data, data.tracks.find(item => item.id === id));
  }

  async albums() {
    const data = this.driver.read();
    return data.albums.map(album => this.describeAlbum(data, album));
  }

  async album(id) {
    const data = this.driver.read();
    const album = data.albums.find(item => item.id === id);
    return album ? this.describeAlbum(data, album) : null;
  }

  describeAlbum(data, album) {
    const tracks = data.tracks.filter(track => track.albumId === album.id);
    return {
      ...album,
      artist: data.artists.find(item => item.id === album.artistId) || null,
      artistName: data.artists.find(item => item.id === album.artistId)?.name || 'Desconhecido',
      trackCount: tracks.length,
      duration: tracks.reduce((total, track) => total + track.duration, 0)
    };
  }

  async albumTracks(albumId) {
    const data = this.driver.read();
    return data.tracks
      .filter(track => track.albumId === albumId)
      .sort((a, b) => a.number - b.number)
      .map(track => this.hydrate(data, track));
  }

  async artists() {
    const data = this.driver.read();
    return data.artists.map(artist => ({
      ...artist,
      albumCount: data.albums.filter(album => album.artistId === artist.id).length,
      cover: data.albums.find(album => album.artistId === artist.id)?.cover || null,
      seed: artist.id
    }));
  }

  async artistAlbums(artistId) {
    const data = this.driver.read();
    return data.albums
      .filter(album => album.artistId === artistId)
      .map(album => this.describeAlbum(data, album));
  }

  async playlists() {
    const data = this.driver.read();
    return data.playlists.map(playlist => this.describePlaylist(data, playlist));
  }

  async playlist(id) {
    const data = this.driver.read();
    const playlist = data.playlists.find(item => item.id === id);
    return playlist ? this.describePlaylist(data, playlist) : null;
  }

  describePlaylist(data, playlist) {
    const tracks = playlist.trackIds
      .map(id => data.tracks.find(track => track.id === id))
      .filter(Boolean);

    return {
      ...playlist,
      trackCount: tracks.length,
      duration: tracks.reduce((total, track) => total + track.duration, 0),
      // A capa da playlist é a do primeiro álbum representado.
      cover: data.albums.find(album => album.id === tracks[0]?.albumId)?.cover || null,
      seed: playlist.id
    };
  }

  async playlistTracks(id) {
    const data = this.driver.read();
    const playlist = data.playlists.find(item => item.id === id);
    if (!playlist) return [];

    return playlist.trackIds
      .map(trackId => this.hydrate(data, data.tracks.find(track => track.id === trackId)))
      .filter(Boolean);
  }

  async liked() {
    const data = this.driver.read();
    return data.tracks.filter(track => track.liked).map(track => this.hydrate(data, track));
  }

  async toggleLike(trackId) {
    const data = this.driver.read();
    const track = data.tracks.find(item => item.id === trackId);
    if (!track) return false;

    track.liked = !track.liked;
    this.driver.write(data);
    return track.liked;
  }

  /** Registra a execução para alimentar "tocadas recentemente". */
  async markPlayed(trackId) {
    const data = this.driver.read();
    const track = data.tracks.find(item => item.id === trackId);
    if (!track) return;

    track.plays = (track.plays || 0) + 1;
    data.history = [trackId, ...data.history.filter(id => id !== trackId)].slice(0, 24);
    this.driver.write(data);
  }

  async recentlyPlayed(limit = 8) {
    const data = this.driver.read();
    return data.history
      .slice(0, limit)
      .map(id => this.hydrate(data, data.tracks.find(track => track.id === id)))
      .filter(Boolean);
  }

  async mostPlayed(limit = 6) {
    const data = this.driver.read();
    return [...data.tracks]
      .filter(track => track.plays > 0)
      .sort((a, b) => b.plays - a.plays)
      .slice(0, limit)
      .map(track => this.hydrate(data, track));
  }

  async search(query) {
    const needle = String(query).trim().toLowerCase();
    if (needle.length < 2) return { tracks: [], albums: [], artists: [], playlists: [] };

    const data = this.driver.read();
    const matches = (value) => String(value).toLowerCase().includes(needle);

    return {
      tracks: data.tracks
        .map(track => this.hydrate(data, track))
        .filter(track => matches(track.title) || matches(track.artistName) || matches(track.albumTitle))
        .slice(0, 30),
      albums: data.albums.filter(album => matches(album.title)).map(album => this.describeAlbum(data, album)),
      artists: (await this.artists()).filter(artist => matches(artist.name)),
      playlists: data.playlists.filter(playlist => matches(playlist.name)).map(playlist => this.describePlaylist(data, playlist))
    };
  }

  async stats() {
    const data = this.driver.read();
    return {
      tracks: data.tracks.length,
      albums: data.albums.length,
      artists: data.artists.length,
      playlists: data.playlists.length,
      duration: data.tracks.reduce((total, track) => total + track.duration, 0)
    };
  }

  async reset() {
    this.driver.reset();
  }
}

export const musicLibrary = new MusicLibrary();
