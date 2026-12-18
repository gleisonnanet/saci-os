/**
 * Tribo OS — TriboOrigin
 *
 * Única fonte de verdade global para origens e portas do sistema.
 * Nenhum módulo, painel ou aplicativo deve escrever portas (8000/8001/8445/8446/8765/8766)
 * espalhadas pelo código.
 *
 * Arquitetura de origens do Tribo OS:
 * - desktopOrigin(): origem principal do Shell e da API do sistema (ex.: http://127.0.0.1:8000 ou https://host:8445)
 * - appOrigin():     origem sandbox isolada para webapps de terceiros/Loja (ex.: http://127.0.0.1:8001 ou https://host:8446)
 */

const APP_TO_DESKTOP = Object.freeze({ '8001': '8000', '8446': '8445', '8766': '8765' });
const DESKTOP_TO_APP = Object.freeze({ '8000': '8001', '8445': '8446', '8765': '8766' });

export function desktopOrigin() {
  if (typeof window !== 'undefined' && window.__TRIBO_DESKTOP_ORIGIN__) {
    return window.__TRIBO_DESKTOP_ORIGIN__;
  }
  const url = new URL(location.href);
  if (url.protocol === 'https:') {
    url.port = APP_TO_DESKTOP[url.port] || url.port || '8445';
    return url.origin;
  }
  url.port = APP_TO_DESKTOP[url.port] || url.port || '8000';
  return url.origin;
}

export function appOrigin() {
  if (typeof window !== 'undefined' && window.__TRIBO_APP_ORIGIN__) {
    return window.__TRIBO_APP_ORIGIN__;
  }
  const url = new URL(location.href);
  if (url.protocol === 'https:') {
    url.port = DESKTOP_TO_APP[url.port] || (APP_TO_DESKTOP[url.port] ? url.port : '8446');
    return url.origin;
  }
  if (url.hostname === 'localhost') url.hostname = '127.0.0.1';
  url.port = DESKTOP_TO_APP[url.port] || (APP_TO_DESKTOP[url.port] ? url.port : '8001');
  return url.origin;
}

export function apiUrl(path = '') {
  return new URL(path, desktopOrigin()).href;
}

export function appUrl(path = '') {
  return new URL(path, appOrigin()).href;
}

export function isSameOriginWindow(win) {
  if (!win) return false;
  try {
    return win.location.origin === location.origin;
  } catch {
    return false;
  }
}

export function parentOrigin() {
  if (typeof window === 'undefined' || window.parent === window) return location.origin;
  return isSameOriginWindow(window.parent) ? location.origin : desktopOrigin();
}

export function postToParent(message, transfer) {
  if (typeof window === 'undefined' || window.parent === window) return false;
  try {
    const target = parentOrigin();
    if (transfer) window.parent.postMessage(message, target, transfer);
    else window.parent.postMessage(message, target);
    return true;
  } catch {
    return false;
  }
}

export function postToDesktop(message, transfer) {
  if (typeof window === 'undefined' || window.top === window) return false;
  try {
    const target = isSameOriginWindow(window.top) ? location.origin : desktopOrigin();
    if (transfer) window.top.postMessage(message, target, transfer);
    else window.top.postMessage(message, target);
    return true;
  } catch {
    return false;
  }
}

export function postToFrame(frame, message, transfer) {
  if (!frame?.contentWindow || !frame.src) return false;
  try {
    const target = isSameOriginWindow(frame.contentWindow)
      ? location.origin
      : new URL(frame.src, location.href).origin;
    if (transfer) frame.contentWindow.postMessage(message, target, transfer);
    else frame.contentWindow.postMessage(message, target);
    return true;
  } catch {
    return false;
  }
}

export const TriboOrigin = Object.freeze({
  desktopOrigin,
  appOrigin,
  apiUrl,
  appUrl,
  isSameOriginWindow,
  parentOrigin,
  postToParent,
  postToDesktop,
  postToFrame,
});

if (typeof window !== 'undefined') {
  window.TriboOrigin = TriboOrigin;
}
