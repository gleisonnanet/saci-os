/**
 * Iara — ComfyClient
 *
 * A ponte com o ComfyUI, pelo backend do Saci OS.
 *
 * Por que não falar direto com o ComfyUI: ele não envia cabeçalhos CORS, então
 * o navegador recusa a chamada. Isso foi medido — `curl` recebe 200 sem
 * `Access-Control-Allow-Origin`, e o `fetch` da página falha. O backend
 * (`backend/main.py`) repassa em `/api/comfy/*`, na mesma origem.
 */

const DEFAULT_BASE = '/api/comfy';
/** Intervalo entre consultas ao histórico durante uma geração. */
const POLL_MS = 900;

export class ComfyError extends Error {
  constructor(message, { cause = null, offline = false } = {}) {
    super(message);
    this.name = 'ComfyError';
    this.cause = cause;
    this.offline = offline;
  }
}

export class ComfyClient {
  constructor(base = DEFAULT_BASE) {
    this.base = base.replace(/\/+$/, '');
    this.clientId = `iara-${Math.random().toString(36).slice(2, 10)}`;
  }

  async request(path, options = {}) {
    let response;
    try {
      response = await fetch(`${this.base}${path}`, options);
    } catch (error) {
      throw new ComfyError('O backend do Saci OS não respondeu.', { cause: error, offline: true });
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new ComfyError(`${response.status} em ${path}${detail ? ` — ${detail.slice(0, 200)}` : ''}`);
    }
    return response;
  }

  /** Estado dos serviços externos, do ponto de vista do backend. */
  async health() {
    try {
      const response = await fetch('/api/health');
      if (!response.ok) throw new Error(String(response.status));
      return response.json();
    } catch {
      return { ok: false, services: {} };
    }
  }

  async systemStats() {
    return (await this.request('/system_stats')).json();
  }

  /** Enfileira um fluxo no formato de API e devolve o identificador. */
  async queue(workflow) {
    const response = await this.request('/prompt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: workflow, client_id: this.clientId })
    });

    const data = await response.json();
    if (!data.prompt_id) {
      // O ComfyUI recusa fluxos inválidos com o motivo detalhado.
      const reason = data.error?.message || data.node_errors ? JSON.stringify(data).slice(0, 300) : 'motivo desconhecido';
      throw new ComfyError(`O ComfyUI recusou o fluxo: ${reason}`);
    }
    return data.prompt_id;
  }

  async history(promptId) {
    return (await this.request(`/history/${encodeURIComponent(promptId)}`)).json();
  }

  /** Quantos trabalhos há na fila — vira a mensagem "aguardando a vez". */
  async queueSize() {
    try {
      const data = await (await this.request('/queue')).json();
      return (data.queue_running?.length || 0) + (data.queue_pending?.length || 0);
    } catch {
      return 0;
    }
  }

  /**
   * Acompanha uma geração até o fim.
   * @param {string} promptId
   * @param {(state: {elapsed: number, queued: number}) => void} [onProgress]
   * @param {{timeout?: number}} [options]
   * @returns {Promise<Array<{filename: string, subfolder: string, type: string}>>}
   */
  async waitFor(promptId, onProgress = () => {}, { timeout = 600000 } = {}) {
    const started = Date.now();

    while (Date.now() - started < timeout) {
      const history = await this.history(promptId);
      const entry = history[promptId];

      if (entry?.status?.status_str === 'error') {
        throw new ComfyError('A geração falhou no ComfyUI. Verifique o console do servidor.');
      }

      if (entry?.outputs) {
        const images = Object.values(entry.outputs).flatMap(output => output.images || []);
        if (images.length) return images;
      }

      onProgress({
        elapsed: (Date.now() - started) / 1000,
        queued: await this.queueSize()
      });

      await new Promise(resolve => setTimeout(resolve, POLL_MS));
    }

    throw new ComfyError('A geração passou do tempo limite.');
  }

  /** Cancela o que está na fila e o que está rodando. */
  async interrupt() {
    await this.request('/interrupt', { method: 'POST' }).catch(() => {});
  }

  /** Endereço da imagem gerada, servido pela mesma ponte. */
  viewUrl(image) {
    const params = new URLSearchParams({
      filename: image.filename,
      subfolder: image.subfolder || '',
      type: image.type || 'output'
    });
    return `${this.base}/view?${params}`;
  }

  /** Envia uma imagem para o ComfyUI — base do img2img que vem depois. */
  async upload(blob, name = 'iara-input.png') {
    const form = new FormData();
    form.append('image', blob, name);
    form.append('overwrite', 'true');

    const response = await this.request('/upload/image', { method: 'POST', body: form });
    return response.json();
  }
}

export const comfy = new ComfyClient();
