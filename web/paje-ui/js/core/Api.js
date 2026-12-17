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

import '../components/TriboFilePicker.js';
import '../components/TriboColorPicker.js';
import '../components/TriboSelect.js';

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

let authPaused = false;
let authModalEl = null;

function serviceLabelForPath(path) {
  const p = String(path || '');
  if (p.startsWith('/api/system')) return 'Monitor do Sistema';
  if (p.startsWith('/api/loja')) return 'Loja de Aplicativos';
  if (p.startsWith('/api/paje/tela')) return 'Tela e Monitores';
  if (p.startsWith('/api/settings')) return 'Configurações do Sistema';
  if (p.startsWith('/api/saci')) return 'Gerenciador de Arquivos (Saci)';
  return p || 'Sistema Tribo OS';
}

function showSingleAuthModal(path) {
  if (typeof document === 'undefined' || !document.body) return;
  const requester = serviceLabelForPath(path);
  if (authModalEl && document.body.contains(authModalEl)) {
    const reqEl = authModalEl.querySelector('[data-auth-requester]');
    if (reqEl && !reqEl.textContent.includes(requester)) {
      reqEl.textContent = requester;
    }
    return;
  }
  const wrap = document.createElement('div');
  wrap.id = 'tribo-auth-modal';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(5,8,15,.72);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:1rem;';
  wrap.innerHTML = `
    <form style="width:min(400px,100%);background:var(--paje-color-surface,#141923);color:var(--paje-color-text,#f0f6fc);border:1px solid var(--paje-color-border,rgba(255,255,255,.16));border-radius:14px;padding:1.35rem;box-shadow:0 24px 64px rgba(0,0,0,.6);display:grid;gap:.85rem;">
      <div style="display:grid;gap:.25rem;">
        <strong style="font-size:1.05rem;">Autenticação necessária</strong>
        <small style="color:var(--paje-color-text-muted,#94a3b8);font-size:.82rem;">Solicitado por: <strong data-auth-requester style="color:var(--paje-color-primary,#3b82f6);"></strong></small>
      </div>
      <p style="margin:0;font-size:.86rem;color:var(--paje-color-text-muted,#94a3b8);line-height:1.45;">Sua sessão expirou ou o serviço foi reiniciado. Digite sua senha para reconectar sem perder a tela atual.</p>
      <input type="password" name="credential" class="paje-input" placeholder="Senha do usuário" autocomplete="current-password" required style="width:100%;">
      <small data-auth-err style="color:var(--paje-color-danger,#ef4444);min-height:1.1em;"></small>
      <div style="display:flex;justify-content:flex-end;gap:.5rem;">
        <button type="submit" class="paje-btn paje-btn-primary">Entrar</button>
      </div>
    </form>
  `;
  wrap.querySelector('[data-auth-requester]').textContent = requester;
  const form = wrap.querySelector('form');
  const input = wrap.querySelector('input');
  const errEl = wrap.querySelector('[data-auth-err]');
  const btn = wrap.querySelector('button[type="submit"]');
  form.onsubmit = async (evt) => {
    evt.preventDefault();
    const credential = input.value;
    if (!credential) return;
    btn.disabled = true;
    errEl.textContent = '';
    try {
      const res = await fetch(api('/api/session/unlock'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential })
      });
      if (!res.ok) {
        errEl.textContent = res.status === 429 ? 'Aguarde 2 segundos e tente novamente.' : 'Senha incorreta.';
        input.select();
        return;
      }
      authPaused = false;
      wrap.remove();
      authModalEl = null;
    } catch {
      errEl.textContent = 'Servidor indisponível no momento.';
    } finally {
      btn.disabled = false;
    }
  };
  document.body.appendChild(wrap);
  authModalEl = wrap;
  setTimeout(() => input.focus(), 30);
}

export async function apiFetch(path, init) {
  await pending;
  if (authPaused && !String(path || '').startsWith('/api/session/')) {
    return new Response(JSON.stringify({ detail: 'login_required' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  const res = await fetch(api(path), init);
  if (res.status === 401 && !String(path || '').startsWith('/api/session/')) {
    authPaused = true;
    showSingleAuthModal(path);
  }
  return res;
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
