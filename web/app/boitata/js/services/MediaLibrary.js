/**
 * Boitatá — MediaLibrary
 *
 * Catálogo de mídias com os metadados técnicos que um player no espírito do
 * VLC precisa expor: contêiner, codecs, taxa de bits, trilhas de áudio,
 * legendas e capítulos.
 *
 * Mesma estratégia dos outros apps do Saci OS: API assíncrona sobre um driver
 * trocável, pronta para o backend FastAPI ler do ffprobe.
 */

const LIB_KEY = 'boitata_library';
const LIB_VERSION_KEY = 'boitata_library_version';
const LIB_VERSION = '1';

const ART = '../../paje-branding/output/wallpapers/master';

function buildSeed() {
  const video = (id, title, extra) => ({
    id,
    title,
    container: 'Matroska (MKV)',
    videoCodec: 'H.265 / HEVC',
    audioCodec: 'E-AC-3 5.1',
    width: 1920,
    height: 1080,
    fps: 24,
    bitrate: 8200,
    sampleRate: 48000,
    subtitleTracks: [
      { id: 'sub-off', label: 'Desativada', lang: '—' },
      { id: 'sub-pt', label: 'Português (BR)', lang: 'por' },
      { id: 'sub-en', label: 'English', lang: 'eng' }
    ],
    audioTracks: [
      { id: 'aud-pt', label: 'Português 5.1', lang: 'por' },
      { id: 'aud-orig', label: 'Original estéreo', lang: 'und' }
    ],
    ...extra
  });

  const videos = [
    video('vd-desktop', 'Demonstração do Desktop Tribo', {
      collection: 'Institucional',
      duration: 84,
      poster: `${ART}/paje_default.png`,
      size: 48.2 * 1024 * 1024,
      chapters: [
        { time: 0, title: 'Abertura' },
        { time: 18, title: 'Área de trabalho' },
        { time: 42, title: 'Saci e arquivos' },
        { time: 66, title: 'Encerramento' }
      ]
    }),
    video('vd-floresta', 'Cyber Floresta — curta', {
      collection: 'Curtas',
      duration: 372,
      poster: `${ART}/cyber_forest.png`,
      size: 1.4 * 1024 * 1024 * 1024,
      bitrate: 12400,
      videoCodec: 'AV1',
      chapters: [
        { time: 0, title: 'Raízes' },
        { time: 94, title: 'Circuito' },
        { time: 210, title: 'Clareira' },
        { time: 306, title: 'Créditos' }
      ]
    }),
    video('vd-matriz', 'Matriz Amazônica — videoclipe', {
      collection: 'Música',
      duration: 265,
      poster: `${ART}/amazon_matrix.png`,
      size: 640 * 1024 * 1024,
      fps: 30,
      audioCodec: 'FLAC estéreo',
      chapters: [
        { time: 0, title: 'Introdução' },
        { time: 78, title: 'Refrão' },
        { time: 186, title: 'Final' }
      ]
    }),
    video('vd-tribal', 'Tribal Escuro — sessão ao vivo', {
      collection: 'Música',
      duration: 498,
      poster: `${ART}/paje_dark_tribal.png`,
      size: 980 * 1024 * 1024,
      bitrate: 9600,
      chapters: [
        { time: 0, title: 'Passagem de som' },
        { time: 120, title: 'Set' },
        { time: 402, title: 'Bis' }
      ]
    }),
    video('vd-constelacao', 'Constelação Xamânica — documentário', {
      collection: 'Documentário',
      duration: 1284,
      poster: `${ART}/shamanic_constellation.png`,
      size: 2.6 * 1024 * 1024 * 1024,
      fps: 25,
      chapters: [
        { time: 0, title: 'Prólogo' },
        { time: 210, title: 'O rio' },
        { time: 620, title: 'A noite' },
        { time: 1050, title: 'Epílogo' }
      ]
    })
  ];

  return {
    videos,
    /** Ordem da lista de reprodução corrente. */
    playlist: videos.map(item => item.id),
    history: ['vd-desktop']
  };
}

export class LocalMediaDriver {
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

/** Contrato para quando os metadados vierem do ffprobe pelo backend. */
export class HttpMediaDriver {
  constructor(baseUrl = '/api/media') {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async request(endpoint, options = {}) {
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options
    });
    if (!response.ok) throw new Error(`MediaLibrary: ${response.status} em ${endpoint}`);
    return response.json();
  }
}

export class MediaLibrary {
  constructor(driver = new LocalMediaDriver()) {
    this.driver = driver;
  }

  async all() {
    return this.driver.read().videos;
  }

  async get(id) {
    return this.driver.read().videos.find(video => video.id === id) || null;
  }

  /** Itens na ordem da lista de reprodução. */
  async playlist() {
    const data = this.driver.read();
    return data.playlist.map(id => data.videos.find(video => video.id === id)).filter(Boolean);
  }

  async setPlaylist(ids) {
    const data = this.driver.read();
    data.playlist = ids;
    this.driver.write(data);
  }

  async removeFromPlaylist(id) {
    const data = this.driver.read();
    data.playlist = data.playlist.filter(item => item !== id);
    this.driver.write(data);
  }

  async restorePlaylist() {
    const data = this.driver.read();
    data.playlist = data.videos.map(video => video.id);
    this.driver.write(data);
  }

  /** Agrupamento por coleção, para a barra lateral. */
  async collections() {
    const videos = await this.all();
    const groups = new Map();

    videos.forEach(video => {
      if (!groups.has(video.collection)) groups.set(video.collection, []);
      groups.get(video.collection).push(video);
    });

    return [...groups.entries()].map(([name, items]) => ({ name, items }));
  }

  async reset() {
    this.driver.reset();
  }
}

export const mediaLibrary = new MediaLibrary();
