import { desktopOrigin, apiUrl, postToDesktop, isSameOriginWindow } from './TriboOrigin.js';

export function acceptFiles(types, open, fail) {
  if (window === parent || isSameOriginWindow(parent)) return;
  const shell = desktopOrigin();
  window.addEventListener('message', event => {
    if (event.source !== parent || event.origin !== shell || event.data?.type !== 'tribo:open-file') return;
    const { path, mime } = event.data;
    if (typeof path === 'string' && types.includes(mime)) Promise.resolve(open(path, mime)).catch(fail);
  });
  postToDesktop({ type: 'tribo:files-ready' });
}

export function workspaceMedia(path) {
  const url = new URL(apiUrl('/api/apps/service-workspace.files/media'));
  url.searchParams.set('path', path);
  return url.href;
}
