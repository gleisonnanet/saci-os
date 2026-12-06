/**
 * Pajé Desktop — AppRegistry
 *
 * O catálogo de aplicações do sistema. Alimenta os dois modos: o menu por
 * categorias do modo desktop e o anel do modo futurista.
 */

export const CATEGORIES = [
  { id: 'sistema', label: 'Sistema', icon: 'config', accent: '#E67E22' },
  { id: 'midia', label: 'Mídia', icon: 'album', accent: '#D4A017' },
  { id: 'rede', label: 'Rede', icon: 'album', accent: '#3498DB' },
  { id: 'criacao', label: 'Criação', icon: 'image', accent: '#9B59B6' },
  { id: 'ferramentas', label: 'Ferramentas', icon: 'code', accent: '#2ECC71' }
];

export const APPS = [
  {
    id: 'saci', tags: ['arquivos', 'pastas', 'documentos'], name: 'Saci Arquivos', subtitle: 'Gerenciador de arquivos',
    url: '/app/saci/index.html', logo: '/app/saci/image/logo/logo.png',
    icon: 'folder', accent: '#E67E22', category: 'sistema',
    width: 1180, height: 760
  },
  {
    id: 'uirapuru', tags: ['áudio', 'música', 'playlist'], name: 'Uirapuru', subtitle: 'Player de música',
    url: '/app/uirapuru/index.html', logo: '/app/uirapuru/image/logo/logo.png',
    icon: 'music', accent: '#D4A017', category: 'midia',
    width: 1140, height: 740
  },
  {
    id: 'boitata', tags: ['vídeo', 'filme', 'legenda'], name: 'Boitatá', subtitle: 'Player de vídeo',
    url: '/app/boitata/index.html', logo: '/app/boitata/image/logo/logo.png',
    icon: 'video', accent: '#E74C3C', category: 'midia',
    width: 1180, height: 780
  },
  {
    id: 'tupa', tags: ['email', 'correio', 'mensagem'], name: 'Tupã', subtitle: 'Correio',
    url: '/app/tupa/index.html', logo: '/app/tupa/image/logo/logo.png',
    icon: 'document', accent: '#3498DB', category: 'rede',
    width: 1220, height: 780
  },
  {
    id: 'curupira', tags: ['internet', 'web', 'favoritos'], name: 'Curupira', subtitle: 'Navegador',
    url: '/app/curupira/index.html', logo: '/app/curupira/image/logo/logo.png',
    icon: 'album', accent: '#2ECC71', category: 'rede',
    width: 1200, height: 780
  },
  {
    id: 'iara', tags: ['imagem', 'arte', 'ComfyUI'], name: 'Iara', subtitle: 'Estúdio de imagem',
    url: '/app/iara/index.html', logo: '/app/iara/image/logo/logo.png',
    icon: 'image', accent: '#9B59B6', category: 'criacao',
    width: 1220, height: 800
  },
  {
    id: 'jurupari', tags: ['hardware', 'rede', 'configuração'], name: 'Jurupari', subtitle: 'Painel de controle',
    url: '/app/jurupari/index.html', logo: null,
    icon: 'config', accent: '#D4A017', category: 'sistema',
    width: 1240, height: 820
  },
  {
    id: 'pajeui', tags: ['design', 'componentes'], name: 'Pajé UI', subtitle: 'Design system',
    url: '/app/../paje-ui/index.html', logo: null,
    icon: 'view-grid', accent: '#95A5A6', category: 'ferramentas',
    width: 1080, height: 720
  }
];

/**
 * Os programas da máquina, carregados do backend quando ele responde.
 *
 * Eles não entram em `APPS`: uma coisa é a aplicação do Pajé, que abre num
 * quadro da página; outra é o programa nativo, que abre numa janela do i3.
 * Misturar os dois numa lista só faria o resto do sistema ter de perguntar
 * "de que tipo é este?" a cada uso.
 */
export const NATIVE = [];

export const NATIVE_CATEGORY = {
  id: 'nativos', label: 'Programas', icon: 'package', accent: '#95A5A6'
};

export async function loadNative() {
  try {
    const { native } = await import('./NativeApps.js');
    const lista = await native.list();

    NATIVE.length = 0;
    NATIVE.push(...lista.map(item => ({
      id: item.id,
      name: item.name,
      subtitle: item.comment || item.category,
      icon: 'package',
      logo: item.icon ? native.iconUrl(item.id) : null,
      accent: NATIVE_CATEGORY.accent,
      category: 'nativos',
      kind: 'native',
      systemCategory: item.category
    })));

    return NATIVE;
  } catch {
    // Sem backend ou sem i3, o menu fica só com as aplicações do Pajé.
    return [];
  }
}

export function nativeById(id) {
  return NATIVE.find(item => item.id === id) || null;
}

/**
 * Os programas abertos há pouco.
 *
 * O anel do HUD não comporta 138 ícones — e não deveria: um anel com tudo é
 * uma lista redonda, não um atalho. O que cabe ali é o que se usa, e isso o
 * sistema descobre observando. A busca do menu continua cobrindo o resto.
 */
const RECENTES = 'paje_native_recent';

export function rememberNative(id) {
  try {
    const anterior = JSON.parse(localStorage.getItem(RECENTES) || '[]');
    const lista = [id, ...anterior.filter(item => item !== id)].slice(0, 8);
    localStorage.setItem(RECENTES, JSON.stringify(lista));
  } catch {
    /* sem armazenamento: o anel fica com o atalho para o menu */
  }
}

export function recentNative(limit = 6) {
  try {
    const lista = JSON.parse(localStorage.getItem(RECENTES) || '[]');
    return lista.map(nativeById).filter(Boolean).slice(0, limit);
  } catch {
    return [];
  }
}

/** Categorias que têm ao menos uma aplicação, na ordem declarada. */
export function activeCategories() {
  return CATEGORIES.filter(category => APPS.some(app => app.category === category.id));
}

export function appsOf(categoryId) {
  if (categoryId === NATIVE_CATEGORY.id) return NATIVE;
  return APPS.filter(app => app.category === categoryId);
}

export function appById(id) {
  return APPS.find(app => app.id === id) || null;
}

/**
 * A busca cobre os dois mundos, com as do Pajé na frente.
 *
 * São 138 programas nativos nesta máquina contra 8 aplicações do Pajé: sem
 * essa ordem, procurar "iara" devolveria meia dúzia de coisas antes dela.
 */
export function search(query) {
  const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const needle = normalize(String(query).trim());
  if (!needle) return [];

  const casa = item =>
    [item.name, item.subtitle, item.category, ...(item.tags || [])].some(value => value && normalize(value).includes(needle));

  return [...APPS.filter(casa), ...NATIVE.filter(casa)];
}
