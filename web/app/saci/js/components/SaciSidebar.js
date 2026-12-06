/**
 * Saci File Manager — <saci-sidebar>
 * Locais favoritos, árvore de pastas navegável e indicador de armazenamento.
 */

import { PajeElement } from '../../../../paje-ui/js/core/PajeElement.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';
import { SaciContextMenu } from './SaciContextMenu.js';
import { workspaceFS, joinPath, normalizePath } from '../services/WorkspaceFS.js';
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
    /** @type {Set<string>} Pastas expandidas na árvore. */
    this.expanded = new Set(['']);
    this.collapsedSections = new Set();
  }

  render() {
    this.innerHTML = `
      <nav class="saci-sidebar-inner">
        ${this.sectionMarkup('quick', 'Acesso rápido', QUICK_PLACES)}
        ${this.sectionMarkup('places', 'Locais', USER_PLACES)}

        <section class="saci-sidebar-section" data-section="tree">
          <button type="button" class="saci-section-header" data-toggle-section="tree">
            <span class="saci-section-caret">▾</span>
            <span>Árvore de pastas</span>
          </button>
          <div class="saci-section-body" id="saci-tree"></div>
        </section>

        <section class="saci-sidebar-section" data-section="system">
          <button type="button" class="saci-section-header" data-toggle-section="system">
            <span class="saci-section-caret">▾</span>
            <span>Sistema</span>
          </button>
          <div class="saci-section-body">
            <button type="button" class="saci-place" data-path=".Trash" data-droppable="true">
              <paje-symbol name="trash" size="17"></paje-symbol>
              <span class="saci-place-label">Lixeira</span>
              <span class="saci-badge" id="saci-trash-badge" hidden>0</span>
            </button>
          </div>
        </section>
      </nav>

      <footer class="saci-storage" id="saci-storage">
        <div class="saci-storage-head">
          <paje-symbol name="disk" size="16"></paje-symbol>
          <div>
            <strong>pajeWorkspace</strong>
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

  /* ----------------------------- árvore ----------------------------- */

  async renderTree() {
    const container = this.querySelector('#saci-tree');
    if (!container) return;

    const markup = await this.branchMarkup('', 0);
    container.innerHTML = `
      <div class="saci-tree-node">
        <button type="button" class="saci-tree-row ${this.currentPath === '' ? 'is-active' : ''}"
                data-path="" data-droppable="true" style="--depth: 0">
          <span class="saci-tree-caret ${this.expanded.has('') ? 'is-open' : ''}" data-expand="">▸</span>
          <paje-symbol name="home" size="15"></paje-symbol>
          <span class="saci-tree-label">pajeWorkspace</span>
        </button>
        ${markup}
      </div>
    `;
    this.bindTreeEvents();
  }

  /** Monta recursivamente os ramos expandidos. */
  async branchMarkup(path, depth) {
    if (!this.expanded.has(normalizePath(path))) return '';

    const children = await workspaceFS.list(path, { showHidden: false });
    const folders = children.filter(entry => entry.type === 'dir');
    if (!folders.length) return '';

    const rows = await Promise.all(folders.map(async (folder) => {
      const hasChildren = folder.childCount > 0;
      const isOpen = this.expanded.has(folder.path);
      return `
        <div class="saci-tree-node">
          <button type="button" class="saci-tree-row ${this.currentPath === folder.path ? 'is-active' : ''}"
                  data-path="${escapeHtml(folder.path)}" data-droppable="true" style="--depth: ${depth + 1}">
            <span class="saci-tree-caret ${isOpen ? 'is-open' : ''} ${hasChildren ? '' : 'is-leaf'}"
                  data-expand="${escapeHtml(folder.path)}">▸</span>
            <paje-symbol name="folder" size="15"></paje-symbol>
            <span class="saci-tree-label">${escapeHtml(folder.name)}</span>
          </button>
          ${await this.branchMarkup(folder.path, depth + 1)}
        </div>
      `;
    }));

    return rows.join('');
  }

  bindTreeEvents() {
    this.querySelectorAll('.saci-tree-row').forEach(row => {
      this.listen(row, 'click', (event) => {
        if (event.target.closest('[data-expand]')) return;
        globalEventBus.emit('saci:navigate', row.dataset.path);
      });
    });

    this.querySelectorAll('[data-expand]').forEach(caret => {
      this.listen(caret, 'click', (event) => {
        event.stopPropagation();
        const path = caret.dataset.expand;
        if (this.expanded.has(path)) {
          this.expanded.delete(path);
        } else {
          this.expanded.add(path);
        }
        this.renderTree();
      });
    });

    this.bindDropTargets(this.querySelectorAll('.saci-tree-row[data-droppable]'));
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
    this.querySelectorAll('.saci-tree-row').forEach(row => {
      row.classList.toggle('is-active', row.dataset.path === this.currentPath);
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

  /** Garante que a pasta atual esteja visível na árvore. */
  expandTo(path) {
    const segments = normalizePath(path).split('/').filter(Boolean);
    let cursor = '';
    this.expanded.add('');
    segments.forEach(segment => {
      cursor = joinPath(cursor, segment);
      this.expanded.add(cursor);
    });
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
      this.expandTo(path);
      this.renderTree().then(() => this.syncActive());
      this.syncActive();
    });

    globalEventBus.on('saci:fs-changed', () => {
      this.renderTree().then(() => this.syncActive());
      this.refreshStatus();
    });

    this.renderTree().then(() => this.syncActive());
    this.refreshStatus();
  }
}

if (!customElements.get('saci-sidebar')) {
  customElements.define('saci-sidebar', SaciSidebar);
}
