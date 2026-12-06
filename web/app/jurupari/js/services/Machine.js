/**
 * Jurupari — Machine
 *
 * A máquina, lida e comandada pelo backend: áudio (PipeWire), tela (xrandr),
 * câmeras (sysfs) e rede (NetworkManager).
 *
 * Nada aqui é simulado. Quando uma ferramenta não existe na máquina, a
 * resposta traz `available: false` com o motivo, e o painel mostra o motivo em
 * vez de uma lista vazia com cara de erro.
 */

import { apiFetch } from '../../../../paje-ui/js/core/Api.js';

async function ler(caminho) {
  const resposta = await apiFetch(caminho);
  if (!resposta.ok) throw new Error(`o backend respondeu ${resposta.status}`);
  return resposta.json();
}

async function comandar(caminho, corpo) {
  const resposta = await apiFetch(caminho, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo)
  });

  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new Error(dados.error || `o backend respondeu ${resposta.status}`);
  return dados;
}

export const machine = {
  audio: () => ler('/api/machine/audio'),
  display: () => ler('/api/machine/display'),
  video: () => ler('/api/machine/video'),
  network: (wifi = false) => ler(`/api/machine/network${wifi ? '?wifi=true' : ''}`),
  system: () => ler('/api/system'),

  setDefault: (kind, name) => comandar('/api/machine/audio', { action: 'default', kind, name }),
  setVolume: (kind, name, percent) => comandar('/api/machine/audio', { action: 'volume', kind, name, percent }),
  setMute: (kind, name, muted) => comandar('/api/machine/audio', { action: 'mute', kind, name, muted }),
  setMode: (output, mode, rate) => comandar('/api/machine/display', { output, mode, rate }),
  setDevice: (device, up) => comandar('/api/machine/network', { action: 'device', device, up }),
  setWifiRadio: (on) => comandar('/api/machine/network', { action: 'wifi-radio', on })
};
