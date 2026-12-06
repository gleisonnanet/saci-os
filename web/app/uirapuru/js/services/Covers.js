/**
 * Uirapuru — Covers
 *
 * Toda capa do app passa por aqui. Quando o álbum tem arte, ela é usada; quando
 * não tem, o próprio app desenha uma capa determinística a partir da semente,
 * na geometria do Pajé — assim a biblioteca nunca fica com buracos cinzentos.
 */

import { escapeHtml } from '../../../../paje-ui/js/core/format.js';

/** Hash estável: a mesma semente sempre gera a mesma capa. */
function hashOf(seed = '') {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * Matiz dentro da paleta quente do Pajé (âmbar → laranja → terracota), com um
 * desvio ocasional para o verde-mata, para a grade não ficar monocromática.
 */
export function hueOf(seed = '') {
  const hash = hashOf(seed);
  return (hash % 5 === 0) ? 95 + (hash % 40) : 18 + (hash % 32);
}

export function seedOf(item) {
  return item?.seed || item?.id || item?.title || item?.name || 'uirapuru';
}

/** Glifo geométrico da capa gerada: anéis e losangos concêntricos. */
function glyphMarkup(hash) {
  const rings = 2 + (hash % 3);
  const rotation = hash % 45;

  const arcs = Array.from({ length: rings }, (_, index) => {
    const radius = 16 + index * 11;
    const dash = 6 + ((hash >> (index + 1)) % 10);
    return `<circle cx="50" cy="50" r="${radius}" stroke-dasharray="${dash} ${dash + 4}" />`;
  }).join('');

  return `
    <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <g transform="rotate(${rotation} 50 50)">
        ${arcs}
        <path d="M50 24 L62 50 L50 76 L38 50 Z" stroke-width="2.4" />
        <path d="M50 38 L56 50 L50 62 L44 50 Z" fill="currentColor" stroke="none" opacity="0.85" />
      </g>
    </svg>
  `;
}

/**
 * Marcação da capa. `item` pode ser álbum, playlist, artista ou faixa.
 * @param {{cover?: string|null, seed?: string, id?: string, title?: string}} item
 * @param {string} [alt]
 */
export function coverMarkup(item, alt = '') {
  if (item?.cover) {
    return `<img class="uira-cover-art" src="${escapeHtml(item.cover)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async" />`;
  }

  const hash = hashOf(seedOf(item));
  return `
    <div class="uira-cover-art is-generated" style="--h: ${hueOf(seedOf(item))}deg" role="img" aria-label="${escapeHtml(alt)}">
      ${glyphMarkup(hash)}
    </div>
  `;
}

/** Estilo do fundo ambiente (a "luz" que a capa projeta na tela). */
export function backdropStyle(item) {
  if (item?.cover) return `background-image: url("${item.cover}")`;
  return `background-image: none; background-color: hsl(${hueOf(seedOf(item))} 55% 22%)`;
}
