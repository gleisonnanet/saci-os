/**
 * Pajé UI — Api
 *
 * Infraestrutura, não interface: todo aplicativo do Pajé precisa achar o
 * backend, e nenhum deveria ter a sua própria cópia dessa busca.
 *
 * Onde mora o backend.
 *
 * Servido pelo próprio backend, tudo é mesma origem e não há o que resolver.
 * Mas em desenvolvimento a página costuma vir de outro servidor — o Live
 * Server do editor, por exemplo, na porta 5500 — e aí `/api/...` bate num
 * servidor que só tem arquivos: 404 em tudo o que é medido, e o HUD inteiro
 * fica mudo sem dizer por quê.
 *
 * Então o desktop procura o backend em vez de supor que ele está aqui. A
 * ponte já responde a qualquer origem (o CORS do backend existe justamente
 * para isso), e o endereço que funcionou fica guardado para a próxima vez.
 *
 * Para apontar à mão: `?api=http://maquina:8000` ou a chave `paje_api` no
 * armazenamento local.
 */

/** Vazio é a própria origem — o caso normal, servido pelo backend. */
const CANDIDATES = ['', 'http://localhost:8000', 'http://localhost:8777'];
const KEY = 'paje_api';

export function configured(service) {
  return document.querySelector('meta[name="tribo-services"]')?.content.split(/\s+/).includes(service) ?? false;
}

let base = '';

/** O endereço do backend: '' quando ele é a própria origem. */
export function apiBase() {
  return base;
}

export function api(path) {
  return `${base}${path}`;
}

/**
 * A busca começa no carregamento do módulo, e toda chamada espera por ela.
 * Sem isso, um componente que consulta o backend ao nascer dispara antes de
 * saber onde ele está — e leva 404 na própria origem.
 */
let pending = discover();

export function discoverApi() {
  return pending;
}

export async function apiFetch(path, init) {
  await pending;
  return fetch(api(path), init);
}

/** Procurar de novo — depois de subir o backend, ou de trocar o endereço. */
export function rediscoverApi() {
  pending = discover();
  return pending;
}

/** Apontar o backend à mão, pelo painel de administração. */
export function useApiBase(url) {
  const clean = String(url || '').trim().replace(/\/$/, '');
  clean ? localStorage.setItem(KEY, clean) : localStorage.removeItem(KEY);
  return rediscoverApi();
}

/* ------------------------- ajustes guardados no backend ------------------------- */

export async function readSettings() {
  const response = await apiFetch('/api/settings');
  if (!response.ok) throw new Error(`o backend respondeu ${response.status}`);
  return response.json();
}

export async function writeSettings(services) {
  const response = await apiFetch('/api/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(services)
  });

  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `o backend respondeu ${response.status}`);
  return data;
}

export async function readHealth() {
  const response = await apiFetch('/api/health');
  if (!response.ok) throw new Error(`o backend respondeu ${response.status}`);
  return response.json();
}

async function discover() {
  if (location.protocol === 'https:' || document.querySelector('meta[name=tribo-services]')) return (base = '');
  const forced = new URLSearchParams(location.search).get('api') || localStorage.getItem(KEY) || '';
  const list = forced ? [forced, ...CANDIDATES] : CANDIDATES;

  for (const candidate of list) {
    try {
      const response = await fetch(`${candidate}/api/health`, { cache: 'no-store' });
      if (!response.ok) continue;

      base = candidate;
      candidate ? localStorage.setItem(KEY, candidate) : localStorage.removeItem(KEY);
      return candidate;
    } catch {
      /* próximo candidato */
    }
  }

  // Sem backend: quem depende dele já sabe dizer que está sem telemetria.
  base = '';
  localStorage.removeItem(KEY);
  return null;
}
