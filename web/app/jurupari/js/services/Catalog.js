/**
 * Jurupari — Catalog
 *
 * O catálogo de serviços de inteligência artificial: quem existe, onde mora,
 * se responde, e qual deles atende cada papel do sistema.
 *
 * A escolha feita aqui não fica nesta tela: ela vai para o banco do backend
 * (`~/.config/paje/paje.db`), e é de lá que todo processamento pergunta quem
 * fala, quem ouve, quem pensa e quem desenha. Trocar o serviço de voz neste
 * painel troca a voz do agente do desktop, sem tocar em código.
 */

import { apiFetch } from '../../../../paje-ui/js/core/Api.js';

/** Os papéis que o sistema sabe pedir, na ordem em que aparecem. */
export const ROLES = [
  { id: 'llm', label: 'Conversa', hint: 'quem pensa e responde' },
  { id: 'tts', label: 'Voz', hint: 'quem fala' },
  { id: 'asr', label: 'Escuta', hint: 'quem transcreve' },
  { id: 'imagem', label: 'Imagem', hint: 'quem desenha' }
];

export const KINDS = [
  { id: 'llm', label: 'modelo de linguagem' },
  { id: 'tts', label: 'síntese de voz' },
  { id: 'asr', label: 'transcrição' },
  { id: 'imagem', label: 'imagem e vídeo' },
  { id: 'outro', label: 'outro' }
];

async function pedir(caminho, opcoes) {
  const resposta = await apiFetch(caminho, opcoes);
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new Error(dados.error || `o backend respondeu ${resposta.status}`);
  return dados;
}

export const catalog = {
  /** Todo o catálogo; com `probe`, cada serviço é sondado de verdade. */
  list: (probe = true) => pedir(`/api/services${probe ? '?probe=true' : ''}`),

  save: (service) => pedir('/api/services', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(service)
  }),

  remove: (slug) => pedir(`/api/services/${encodeURIComponent(slug)}`, { method: 'DELETE' }),

  health: (slug) => pedir(`/api/services/${encodeURIComponent(slug)}/health`),

  /** A API do serviço, lida do próprio serviço — FastAPI publica openapi.json. */
  api: (slug) => pedir(`/api/services/${encodeURIComponent(slug)}/api`),

  assign: (capability, slug, options = {}) => pedir(`/api/capabilities/${capability}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug, options })
  })
};
