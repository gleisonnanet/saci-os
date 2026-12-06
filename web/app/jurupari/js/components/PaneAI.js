/**
 * Jurupari — <jurupari-ai>
 *
 * Os serviços de inteligência artificial da casa, e quem atende cada papel.
 *
 * Esta é a seção que justifica o banco de dados. O sistema não tem *um*
 * serviço de IA: tem uma família deles, e mais de uma implementação disputando
 * o mesmo papel — Kokoro e OmniVoice falam a mesma API e ambos sabem falar.
 * O que se guarda, então, não é um endereço: é um catálogo, mais a escolha de
 * quem atende cada papel, mais as opções de cada escolha.
 *
 * E a escolha não fica nesta tela. Ela vai para `~/.config/paje/paje.db`, e é
 * de lá que todo processamento pergunta quem fala, quem ouve e quem pensa.
 * Trocar a voz aqui troca a voz do agente do desktop, sem tocar em código.
 *
 * As rotas de cada serviço também não são uma lista escrita à mão: os serviços
 * desta casa são FastAPI, e FastAPI publica `/openapi.json`. O painel pergunta
 * a cada um o que ele sabe fazer — e fica sabendo na hora em que a API muda.
 */

import { JurupariPane } from './JurupariPane.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { catalog, ROLES, KINDS } from '../services/Catalog.js';
import { apiFetch } from '../../../../paje-ui/js/core/Api.js';
import { escapeHtml } from '../../../../paje-ui/js/core/format.js';

/** Onde cada tipo de serviço guarda a sua lista de opções. */
const OPTION_SOURCES = {
  tts: {
    path: 'api/voices', field: 'voice', label: 'Voz',
    pick: dados => (dados.voices || []).map(item => item.name),
    // No Kokoro, as vozes portuguesas começam com pf_ (feminina) e pm_.
    prefer: nome => /^p[fm]_/.test(nome)
  },
  llm: {
    path: 'api/tags', field: 'model', label: 'Modelo',
    pick: dados => (dados.models || []).map(item => item.name),
    // Pequeno o bastante para responder enquanto se olha para o agente, e
    // grande o bastante para responder alguma coisa: os de 0,5 e 0,8 bilhão
    // cabem no tempo mas não cabem na pergunta.
    prefer: nome => /1\.5b/i.test(nome) || /:3b/i.test(nome)
  }
};

export class PaneAI extends JurupariPane {
  constructor() {
    super();
    this.aberto = null;
  }

  render() {
    // A faixa ao vivo fica fora do corpo de propósito: o corpo é redesenhado a
    // cada leitura do catálogo, e o progresso não pode piscar por causa disso.
    this.innerHTML = this.frame(
      'Inteligência artificial',
      'o catálogo de serviços, quem atende cada papel e o que cada um sabe fazer',
      '<p class="jur-empty">lendo o catálogo…</p>'
    ) + `
      <aside class="jur-live" data-live hidden>
        <span class="jur-live-dot"></span>
        <strong data-live-title>—</strong>
        <div class="jur-live-bar"><i data-live-fill></i></div>
        <span class="jur-live-value" data-live-value></span>
      </aside>
    `;
  }

  /**
   * O que o ComfyUI está fazendo, no instante em que acontece.
   *
   * O catálogo diz quem existe; isto diz o que está acontecendo. São as duas
   * perguntas de um painel de serviços, e a segunda não se responde com
   * sondagem: quando a resposta chega, já é passado.
   */
  absorb(evento) {
    const faixa = this.querySelector('[data-live]');
    if (!faixa || evento.service !== 'comfyui') return;

    if (evento.type === 'status') {
      const naFila = evento.data?.status?.exec_info?.queue_remaining ?? 0;
      if (!naFila) {
        faixa.hidden = true;
        return;
      }
      faixa.hidden = false;
      this.querySelector('[data-live-title]').textContent =
        `ComfyUI · ${naFila} ${naFila === 1 ? 'item na fila' : 'itens na fila'}`;
    }

    const nos = evento.data?.nodes;
    const rodando = nos && Object.entries(nos).find(([, estado]) => estado.state === 'running');
    const progresso = evento.type === 'progress'
      ? { value: evento.data.value, max: evento.data.max, node: evento.data.node }
      : (rodando ? { value: rodando[1].value, max: rodando[1].max, node: rodando[1].node_id ?? rodando[0] } : null);

    if (!progresso || !progresso.max) return;

    faixa.hidden = false;
    this.querySelector('[data-live-title]').textContent = `ComfyUI · nó ${progresso.node}`;
    this.querySelector('[data-live-fill]').style.width =
      `${Math.round((progresso.value / progresso.max) * 100)}%`;
    this.querySelector('[data-live-value]').textContent = `${progresso.value}/${progresso.max}`;
  }

  async load() {
    const dados = await catalog.list(true);
    this.dados = dados;

    this.querySelector('[data-body]').innerHTML = `
      <h3 class="jur-group-title">Papéis <small>quem o sistema chama para cada coisa</small></h3>
      <div class="jur-assign">
        ${ROLES.map(papel => this.role(papel, dados)).join('')}
      </div>

      <h3 class="jur-group-title">
        Serviços
        <small>${dados.services.filter(item => item.health?.online).length} de ${dados.services.length} no ar</small>
      </h3>
      ${dados.services.map(servico => this.service(servico, dados.capabilities)).join('')}

      <details class="jur-new">
        <summary>registrar outro serviço</summary>
        <form class="jur-form" data-new>
          <label><span>Apelido</span><input name="slug" placeholder="piper" required /></label>
          <label><span>Nome</span><input name="name" placeholder="Piper TTS" /></label>
          <label><span>Tipo</span>
            <select name="kind">
              ${KINDS.map(k => `<option value="${k.id}">${k.label}</option>`).join('')}
            </select>
          </label>
          <label><span>Endereço</span><input name="base_url" placeholder="http://192.168.15.6:9000" required /></label>
          <label><span>Saúde</span><input name="health_path" placeholder="/health" value="/health" /></label>
          <button type="submit" class="jur-btn is-strong">registrar</button>
        </form>
      </details>
    `;

    this.fillOptions();
  }

  role(papel, dados) {
    const escolha = dados.capabilities[papel.id] || {};
    const candidatos = dados.services.filter(item => item.kind === papel.id);
    const servico = dados.services.find(item => item.slug === escolha.slug);
    const vivo = servico?.health?.online;

    return `
      <article class="jur-assign-card" data-role="${papel.id}" data-on="${Boolean(vivo)}">
        <header>
          <strong>${papel.label}</strong>
          <span>${papel.hint}</span>
        </header>

        <select data-role-service>
          <option value="">— ninguém —</option>
          ${candidatos.map(item => `
            <option value="${escapeHtml(item.slug)}" ${item.slug === escolha.slug ? 'selected' : ''}>
              ${escapeHtml(item.name)}
            </option>
          `).join('')}
        </select>

        <div data-role-options class="jur-assign-options"></div>

        <footer>
          <span class="jur-state" data-on="${Boolean(vivo)}">
            ${servico ? (vivo ? `${servico.health.ms} ms` : 'sem resposta') : 'sem serviço'}
          </span>
        </footer>
      </article>
    `;
  }

  service(servico, capacidades) {
    const papeis = Object.entries(capacidades)
      .filter(([, valor]) => valor.slug === servico.slug)
      .map(([papel]) => ROLES.find(item => item.id === papel)?.label || papel);
    const saude = servico.health || {};

    return `
      <article class="jur-service" data-service="${escapeHtml(servico.slug)}">
        <div class="jur-service-id">
          <span class="jur-status-dot" data-on="${Boolean(saude.online)}"></span>
          <span>
            <strong>${escapeHtml(servico.name)}</strong>
            <small>${escapeHtml(servico.base_url)}</small>
          </span>
        </div>

        <div class="jur-service-meta">
          <span class="jur-tag">${escapeHtml(servico.kind)}</span>
          ${papeis.map(papel => `<span class="jur-tag is-role">${escapeHtml(papel)}</span>`).join('')}
          <span class="jur-service-ms">${saude.online ? `${saude.ms} ms` : (saude.detail || 'sem resposta')}</span>
        </div>

        <div class="jur-service-actions">
          <button type="button" class="jur-btn" data-test>testar</button>
          <button type="button" class="jur-btn" data-api>ver API</button>
          <button type="button" class="jur-btn is-danger" data-remove>remover</button>
        </div>

        <div class="jur-service-api" data-api-body hidden></div>
      </article>
    `;
  }

  /** As opções de cada papel vêm do próprio serviço: vozes, modelos. */
  async fillOptions() {
    for (const papel of ROLES) {
      const cartao = this.querySelector(`[data-role="${papel.id}"]`);
      const destino = cartao?.querySelector('[data-role-options]');
      const fonte = OPTION_SOURCES[papel.id];
      const escolha = this.dados.capabilities[papel.id] || {};
      if (!destino || !fonte || !escolha.slug) continue;

      destino.innerHTML = `<span class="jur-inline-note">lendo ${fonte.label.toLowerCase()}…</span>`;

      try {
        const resposta = await apiFetch(`/api/services/${escolha.slug}/proxy/${fonte.path}`);
        const itens = fonte.pick(await resposta.json());

        // Sem escolha guardada, o padrão não pode ser "o primeiro da lista":
        // num catálogo de 54 vozes, o primeiro é inglês, e o sistema fala
        // português. A preferência é explícita, e fica gravada — o que se vê
        // aqui passa a ser exatamente o que o sistema usa.
        let atual = (escolha.options || {})[fonte.field];
        if (!atual && itens.length) {
          atual = (fonte.prefer && itens.find(fonte.prefer)) || itens[0];
          await catalog.assign(papel.id, escolha.slug,
            { ...(escolha.options || {}), [fonte.field]: atual });
          this.dados.capabilities[papel.id] = {
            slug: escolha.slug, options: { ...(escolha.options || {}), [fonte.field]: atual }
          };
        }

        destino.innerHTML = `
          <label class="jur-option">
            <span>${fonte.label}</span>
            <select data-option="${fonte.field}">
              ${itens.map(item => `
                <option value="${escapeHtml(item)}" ${item === atual ? 'selected' : ''}>${escapeHtml(item)}</option>
              `).join('')}
            </select>
          </label>
        `;
      } catch {
        destino.innerHTML = '<span class="jur-inline-note">este serviço não listou opções</span>';
      }
    }
  }

  async assign(papel) {
    const cartao = this.querySelector(`[data-role="${papel}"]`);
    const slug = cartao.querySelector('[data-role-service]').value || null;

    const opcoes = {};
    cartao.querySelectorAll('[data-option]').forEach(campo => {
      if (campo.value) opcoes[campo.dataset.option] = campo.value;
    });

    await catalog.assign(papel, slug, opcoes);
    await this.refresh();
  }

  bind() {
    const corpo = this.querySelector('[data-body]');

    globalEventBus.on('paje:evento', (evento) => this.absorb(evento));

    this.listen(corpo, 'change', async (event) => {
      const cartao = event.target.closest('[data-role]');
      if (!cartao) return;
      try {
        await this.assign(cartao.dataset.role);
      } catch (error) {
        this.fail(error);
      }
    });

    this.listen(corpo, 'submit', async (event) => {
      if (!event.target.matches('[data-new]')) return;
      event.preventDefault();

      const dados = Object.fromEntries(new FormData(event.target).entries());
      try {
        await catalog.save(dados);
        await this.refresh();
      } catch (error) {
        this.fail(error);
      }
    });

    this.listen(corpo, 'click', async (event) => {
      const bloco = event.target.closest('[data-service]');
      if (!bloco) return;
      const slug = bloco.dataset.service;

      try {
        if (event.target.closest('[data-test]')) {
          const saude = await catalog.health(slug);
          bloco.querySelector('.jur-service-ms').textContent = saude.online
            ? `${saude.ms} ms · ${saude.status}`
            : `sem resposta (${saude.detail || '—'})`;
          bloco.querySelector('.jur-status-dot').dataset.on = String(Boolean(saude.online));
          return;
        }

        if (event.target.closest('[data-api]')) return this.showApi(bloco, slug);

        if (event.target.closest('[data-remove]')) {
          const botao = event.target.closest('[data-remove]');
          // Remover um serviço desfaz papéis: pergunta antes.
          if (botao.dataset.sure !== 'true') {
            botao.dataset.sure = 'true';
            botao.textContent = 'confirmar';
            return;
          }
          await catalog.remove(slug);
          await this.refresh();
        }
      } catch (error) {
        this.fail(error);
      }
    });
  }

  async showApi(bloco, slug) {
    const destino = bloco.querySelector('[data-api-body]');

    if (!destino.hidden) {
      destino.hidden = true;
      return;
    }

    destino.hidden = false;
    destino.innerHTML = '<p class="jur-inline-note">perguntando ao serviço…</p>';

    const documento = await catalog.api(slug);
    if (!documento.openapi) {
      destino.innerHTML = `<p class="jur-inline-note">
        este serviço não publica openapi.json (${escapeHtml(documento.reason || 'sem motivo')}) —
        a API dele é própria, como a do Ollama e a do ComfyUI.
      </p>`;
      return;
    }

    destino.innerHTML = `
      <p class="jur-inline-note">
        ${escapeHtml(documento.title || slug)} ${escapeHtml(documento.version || '')} ·
        ${documento.routes.length} rotas, lidas do próprio serviço
      </p>
      <div class="jur-routes">
        ${documento.routes.map(rota => `
          <div class="jur-route">
            <span class="jur-method is-${rota.method.toLowerCase()}">${rota.method}</span>
            <code>${escapeHtml(rota.path)}</code>
            <span>${escapeHtml(rota.summary)}</span>
          </div>
        `).join('')}
      </div>
    `;
  }
}

if (!customElements.get('jurupari-ai')) {
  customElements.define('jurupari-ai', PaneAI);
}
