/**
 * Saci File Manager — <saci-sidebar>
 * Locais favoritos e indicador de armazenamento.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { SaciContextMenu } from './SaciContextMenu.js';
import { workspaceFS } from '../services/WorkspaceFS.js';
import { formatBytes, escapeHtml } from '../services/Formatters.js';

/** Locais virtuais resolvidos pelo SaciApp, não pelo sistema de arquivos. */
const QUICK_PLACES = [
  { path: '', icon: 'home', label: 'Início' },
  { path: 'saci:recent', icon: 'clock', label: 'Recentes' },
  { path: 'saci:starred', icon: 'star', label: 'Favoritos' }
];

const USER_PLACES = [
  { path: 'Desktop', icon: 'desktop', label: 'Área de Trabalho' },
  { path: 'Documents', icon: 'document', label: 'Documentos' },
  { path: 'Downloads', icon: 'download', label: 'Downloads' },
  { path: 'Pictures', icon: 'image', label: 'Imagens' },
  { path: 'Music', icon: 'music', label: 'Músicas' },
  { path: 'Videos', icon: 'video', label: 'Vídeos' },
  { path: 'Projects', icon: 'code', label: 'Projetos' }
];

export class SaciSidebar extends PajeElement {
  constructor() {
    super();
    this.currentPath = '';
    this.collapsedSections = new Set();
  }

  render() {
    this.innerHTML = `
      <nav class="saci-sidebar-inner">
        ${this.sectionMarkup('quick', 'Acesso rápido', QUICK_PLACES)}
        ${this.sectionMarkup('places', 'Locais', USER_PLACES)}

            <button type="button" class="saci-place" data-path=".Trash" data-droppable="true">
              <paje-symbol name="trash" size="17"></paje-symbol>
              <span class="saci-place-label">Lixeira</span>
              <span class="saci-badge" id="saci-trash-badge" hidden>0</span>
            </button>
      </nav>

      <footer class="saci-storage" id="saci-storage">
        <div class="saci-storage-head">
          <paje-symbol name="disk" size="16"></paje-symbol>
          <div>
            <strong>Armazenamento</strong>
            <span id="saci-storage-caption">Calculando…</span>
          </div>
        </div>
        <div class="saci-storage-track"><div class="saci-storage-fill" id="saci-storage-fill"></div></div>
      </footer>
    `;
  }

  sectionMarkup(id, title, places) {
    return `
      <section class="saci-sidebar-section" data-section="${id}">
        <button type="button" class="saci-section-header" data-toggle-section="${id}">
          <span class="saci-section-caret">▾</span>
          <span>${title}</span>
        </button>
        <div class="saci-section-body">
          ${places.map(place => `
            <button type="button" class="saci-place" data-path="${escapeHtml(place.path)}"
                    ${place.path.startsWith('saci:') ? '' : 'data-droppable="true"'}>
              <paje-symbol name="${place.icon}" size="17"></paje-symbol>
              <span class="saci-place-label">${escapeHtml(place.label)}</span>
            </button>
          `).join('')}
        </div>
      </section>
    `;
  }

  /* ------------------------- arrastar e soltar ------------------------- */

  bindDropTargets(elements) {
    elements.forEach(element => {
      this.listen(element, 'dragover', (event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        element.classList.add('is-drop-target');
      });
      this.listen(element, 'dragleave', () => element.classList.remove('is-drop-target'));
      this.listen(element, 'drop', (event) => {
        event.preventDefault();
        element.classList.remove('is-drop-target');

        try {
          const paths = JSON.parse(event.dataTransfer.getData('application/x-saci-items') || '[]');
          if (!paths.length) return;

          const destination = element.dataset.path;
          if (destination === '.Trash') {
            globalEventBus.emit('saci:trash-items', { paths });
          } else {
            globalEventBus.emit('saci:move-items', { paths, destination });
          }
        } catch {
          /* payload inválido */
        }
      });
    });
  }

  /* ------------------------------ estado ------------------------------ */

  syncActive() {
    this.querySelectorAll('.saci-place').forEach(place => {
      place.classList.toggle('is-active', place.dataset.path === this.currentPath);
    });
  }

  async refreshStatus() {
    const [usage, trashCount] = await Promise.all([workspaceFS.usage(), workspaceFS.trashCount()]);

    const caption = this.querySelector('#saci-storage-caption');
    const fill = this.querySelector('#saci-storage-fill');
    if (caption) caption.textContent = `${formatBytes(usage.free)} livres de ${formatBytes(usage.total)}`;
    if (fill) fill.style.width = `${Math.max(2, usage.percent)}%`;

    const badge = this.querySelector('#saci-trash-badge');
    if (badge) {
      badge.textContent = String(trashCount);
      badge.hidden = trashCount === 0;
    }
  }

  setupEvents() {
    this.querySelectorAll('.saci-place').forEach(place => {
      this.listen(place, 'click', () => {
        globalEventBus.emit('saci:navigate', place.dataset.path);
      });
      this.listen(place, 'contextmenu', (event) => {
        event.preventDefault();
        const path = place.dataset.path;
        SaciContextMenu.open(event.clientX, event.clientY, [
          { label: 'Abrir', icon: 'chevron-right', action: () => globalEventBus.emit('saci:navigate', path) },
          { label: 'Abrir em nova aba', icon: 'plus', action: () => globalEventBus.emit('saci:tab-new', path) },
          ...(path === '.Trash'
            ? [{ separator: true }, { label: 'Esvaziar a lixeira', icon: 'trash', danger: true, action: () => globalEventBus.emit('saci:empty-trash') }]
            : [])
        ]);
      });
    });

    this.querySelectorAll('[data-toggle-section]').forEach(header => {
      this.listen(header, 'click', () => {
        const id = header.dataset.toggleSection;
        const section = this.querySelector(`[data-section="${id}"]`);
        const collapsed = this.collapsedSections.has(id);

        if (collapsed) {
          this.collapsedSections.delete(id);
        } else {
          this.collapsedSections.add(id);
        }
        section?.classList.toggle('is-collapsed', !collapsed);
      });
    });

    this.bindDropTargets(this.querySelectorAll('.saci-place[data-droppable]'));

    globalEventBus.on('saci:location-changed', ({ path }) => {
      this.currentPath = path;
      this.syncActive();
    });

    globalEventBus.on('saci:fs-changed', () => {
      this.refreshStatus();
    });

    this.syncActive();
    this.refreshStatus();
  }
}

if (!customElements.get('saci-sidebar')) {
  customElements.define('saci-sidebar', SaciSidebar);
}
