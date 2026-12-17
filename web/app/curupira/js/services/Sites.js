/**
 * Curupira — Sites
 *
 * O catálogo que o navegador conhece de saída: as páginas internas do próprio
 * Curupira, as aplicações do Saci OS e alguns endereços externos.
 *
 * O Saci OS é feito de páginas web — então navegar o sistema é navegação de
 * verdade: mesma origem, com título, histórico, busca na página e zoom
 * funcionando como em qualquer site.
 */

/** Esquema das páginas internas, no lugar do about: dos outros navegadores. */
export const SCHEME = 'paje://';

export const INTERNAL_PAGES = {
  inicio: { title: 'Nova aba', icon: 'home' },
  historico: { title: 'Histórico', icon: 'clock' },
  favoritos: { title: 'Favoritos', icon: 'star' },
  busca: { title: 'Busca', icon: 'search' },
  config: { title: 'Configurações', icon: 'config' },
  sobre: { title: 'Sobre o Curupira', icon: 'info' }
};

/** As aplicações do sistema, servidas da mesma origem. */
export const PAJE_APPS = [
  { title: 'Saci', subtitle: 'Gerenciador de arquivos', url: '../saci/index.html', icon: 'folder', accent: '#E67E22' },
  { title: 'Uirapuru', subtitle: 'Player de música', url: '../UirapuruPlayer/index.html', icon: 'music', accent: '#D4A017' },
  { title: 'Boitatá', subtitle: 'Player de vídeo', url: '../BoitatáPlayer/index.html', icon: 'video', accent: '#E74C3C' },
  { title: 'Tupã', subtitle: 'Correio', url: '../TupãMail/index.html', icon: 'document', accent: '#3498DB' },
  { title: 'Tribo UI', subtitle: 'Design system', url: '../../paje-ui/index.html', icon: 'view-grid', accent: '#9B59B6' }
];

/**
 * Endereços externos de exemplo. O campo `frameable` foi verificado nos
 * cabeçalhos de cada site — não é palpite:
 *   example.com          sem X-Frame-Options
 *   wiki.archlinux.org   sem X-Frame-Options
 *   developer.mozilla.org  X-Frame-Options: DENY
 */
export const EXTERNAL_SITES = [
  { title: 'Exemplo', url: 'https://example.com', frameable: true },
  { title: 'Arch Wiki', url: 'https://wiki.archlinux.org', frameable: true },
  { title: 'MDN Web Docs', url: 'https://developer.mozilla.org', frameable: false }
];

/** Decide se o texto digitado é endereço ou termo de busca. */
export function looksLikeUrl(input) {
  const text = String(input).trim();
  if (!text || /\s/.test(text)) return false;
  if (text.startsWith(SCHEME)) return true;
  if (/^https?:\/\//i.test(text)) return true;
  if (text.startsWith('../') || text.startsWith('./') || text.endsWith('.html')) return true;
  return /^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(text);
}

/** Normaliza o que foi digitado num endereço navegável. */
export function toUrl(input) {
  const text = String(input).trim();
  if (text.startsWith(SCHEME) || /^https?:\/\//i.test(text)) return text;
  if (text.startsWith('../') || text.startsWith('./')) return text;
  return `https://${text}`;
}

/** Nome curto exibido na aba e no histórico. */
export function hostOf(url) {
  if (url.startsWith(SCHEME)) {
    const page = url.slice(SCHEME.length).split('/')[0];
    return INTERNAL_PAGES[page]?.title || 'Curupira';
  }

  const app = PAJE_APPS.find(item => item.url === url);
  if (app) return app.title;

  try {
    return new URL(url, location.href).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Uma página interna, um app do Pajé ou a web aberta? */
export function kindOf(url) {
  if (url.startsWith(SCHEME)) return 'internal';
  if (url.startsWith('../') || url.startsWith('./')) return 'app';
  return 'web';
}
