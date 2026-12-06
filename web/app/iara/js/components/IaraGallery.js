/**
 * Iara — <iara-gallery>
 * A tira de gerações: clicar traz de volta ao palco, com os parâmetros.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { escapeHtml, pluralize } from '../../../../paje-ui/js/core/format.js';
import { gallery } from '../services/Gallery.js';
import { comfy } from '../services/ComfyClient.js';
import { iaraState } from '../services/IaraState.js';

export class IaraGallery extends PajeElement {
  render() {
    this.innerHTML = `
      <div class="iara-gallery">
        <header class="iara-gallery-head">
          <h2>Gerações</h2>
          <span id="iara-gallery-count"></span>
          <button type="button" class="iara-icon-btn is-sm" id="iara-gallery-clear" title="Limpar histórico">
            <paje-symbol name="trash" size="14"></paje-symbol>
          </button>
        </header>
        <div class="iara-gallery-items" id="iara-gallery-items"></div>
      </div>
    `;
  }

  async refresh() {
    const host = this.querySelector('#iara-gallery-items');
    const count = this.querySelector('#iara-gallery-count');
    if (!host) return;

    const items = await gallery.all();
    if (count) count.textContent = items.length ? pluralize(items.length, 'imagem', 'imagens') : '';

    if (!items.length) {
      host.innerHTML = '<p class="iara-gallery-empty">Nada gerado ainda nesta máquina.</p>';
      return;
    }

    host.innerHTML = items.map(item => `
      <figure class="iara-thumb" data-item="${item.id}" tabindex="0" title="${escapeHtml(item.prompt || 'sem descrição')}">
        <img src="${escapeHtml(comfy.viewUrl(item.image))}" alt="" loading="lazy" decoding="async" />
        <figcaption>
          <span class="iara-thumb-size">${item.width}×${item.height}</span>
          <button type="button" class="iara-thumb-star ${item.starred ? 'is-on' : ''}" data-star="${item.id}"
                  title="${item.starred ? 'Remover destaque' : 'Destacar'}">
            <paje-symbol name="${item.starred ? 'star-fill' : 'star'}" size="12"></paje-symbol>
          </button>
        </figcaption>
        <button type="button" class="iara-thumb-remove" data-remove="${item.id}" title="Remover">
          <paje-symbol name="close" size="11"></paje-symbol>
        </button>
      </figure>
    `).join('');
  }

  setupEvents() {
    this.listen(this, 'click', async (event) => {
      const star = event.target.closest('[data-star]');
      if (star) {
        event.stopPropagation();
        await gallery.toggleStar(star.dataset.star);
        return this.refresh();
      }

      const remove = event.target.closest('[data-remove]');
      if (remove) {
        event.stopPropagation();
        await gallery.remove(remove.dataset.remove);
        return this.refresh();
      }

      if (event.target.closest('#iara-gallery-clear')) {
        await gallery.clear();
        return this.refresh();
      }

      const item = event.target.closest('[data-item]');
      if (!item) return;

      const record = await gallery.get(item.dataset.item);
      if (!record) return;

      // Trazer de volta traz também os parâmetros que a produziram.
      globalEventBus.emit('iara:load-url', { url: comfy.viewUrl(record.image) });
      iaraState.set('settings', {
        ...iaraState.get('settings'),
        prompt: record.prompt,
        negative: record.negative,
        style: record.style,
        width: record.width,
        height: record.height,
        steps: record.steps,
        cfg: record.cfg,
        seed: record.seed
      });
      globalEventBus.emit('iara:settings-applied');
    });

    globalEventBus.on('iara:gallery-changed', () => this.refresh());

    this.refresh();
  }
}

if (!customElements.get('iara-gallery')) {
  customElements.define('iara-gallery', IaraGallery);
}
