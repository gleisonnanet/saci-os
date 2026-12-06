/**
 * Iara — Módulo principal
 *
 * Estúdio de imagem do Saci OS, integrado ao ComfyUI.
 *
 * É a primeira aplicação do sistema que funciona de verdade sem esperar o
 * resto do backend: o ComfyUI já existe e fala HTTP, e a ponte em
 * `backend/main.py` resolve o CORS. Descrição → imagem → ajustes → arquivo.
 */

import { globalEventBus } from '../../../paje-ui/js/core/EventBus.js';
import { PajeToast } from '../../../paje-ui/js/components/PajeToast.js';
import '../../../paje-ui/js/components/PajeSymbol.js';
import { pluralize } from '../../../paje-ui/js/core/format.js';

import { iaraState } from './services/IaraState.js';
import { comfy, ComfyError } from './services/ComfyClient.js';
import { gallery } from './services/Gallery.js';
import { buildWorkflow, randomSeed } from './services/Workflows.js';

import './components/IaraMark.js';
import './components/IaraToolbar.js';
import './components/IaraStage.js';
import './components/IaraPanel.js';
import './components/IaraGallery.js';

export class IaraApp {
  constructor() {
    this.root = document.querySelector('.iara-app-window');
    this.generating = false;

    this.bindGeneration();
    this.bindFiles();
    this.bindLayout();
    this.bindShortcuts();

    this.applyTheme();
    this.applyLayout();
  }

  get stage() {
    return document.querySelector('iara-stage');
  }

  /* ------------------------------- geração ------------------------------- */

  bindGeneration() {
    globalEventBus.on('iara:generate', (settings) => this.generate(settings));
    globalEventBus.on('iara:cancel', () => this.cancel());
    globalEventBus.on('iara:error', ({ message }) => {
      PajeToast.show({ type: 'error', title: 'Erro', message });
    });
  }

  async generate(settings) {
    if (this.generating) return;

    if (!settings.prompt.trim() && settings.style === 'livre') {
      PajeToast.show({ type: 'warning', title: 'Sem descrição', message: 'Escreva o que você quer ver.' });
      return;
    }

    // Semente vazia significa "sorteie" — mas registramos a que foi usada.
    const seed = settings.seed ?? randomSeed();
    const resolved = { ...settings, seed };

    this.generating = true;
    iaraState.set('status', 'enfileirando');
    this.stage?.setBusy(true, { label: 'Enviando ao ComfyUI…', detail: '' });

    try {
      const workflow = await buildWorkflow(resolved);
      const promptId = await comfy.queue(workflow);

      iaraState.set('status', 'gerando');
      this.stage?.setBusy(true, { label: 'Gerando…', detail: 'na fila' });

      const images = await comfy.waitFor(promptId, ({ elapsed, queued }) => {
        const fila = queued > 1 ? ` · ${queued} na fila` : '';
        this.stage?.setBusyDetail(`${elapsed.toFixed(0)} s${fila}`);
      });

      // A primeira vai para o palco; todas entram na galeria.
      await this.stage?.loadUrl(comfy.viewUrl(images[0]));
      for (const image of images) {
        await gallery.add({ image, settings: resolved, promptId });
      }

      globalEventBus.emit('iara:gallery-changed');
      iaraState.set('settings', { ...iaraState.get('settings'), seed });
      globalEventBus.emit('iara:settings-applied');

      PajeToast.show({
        type: 'success',
        title: 'Pronto',
        message: `${pluralize(images.length, 'imagem gerada', 'imagens geradas')} · semente ${seed}`
      });
    } catch (error) {
      const offline = error instanceof ComfyError && error.offline;
      PajeToast.show({
        type: 'error',
        title: offline ? 'Backend fora do ar' : 'A geração falhou',
        message: offline
          ? 'Inicie o backend: uvicorn backend.main:app --port 8000'
          : error.message
      });
      iaraState.set('statusDetail', error.message);
      globalEventBus.emit('iara:health');
    } finally {
      this.generating = false;
      iaraState.set('status', 'ocioso');
      this.stage?.setBusy(false);
    }
  }

  async cancel() {
    if (!this.generating) return;
    await comfy.interrupt();
    PajeToast.show({ type: 'info', title: 'Interrompido', message: 'O ComfyUI foi avisado.' });
  }

  /* ------------------------------- arquivos ------------------------------- */

  bindFiles() {
    globalEventBus.on('iara:export', () => this.export());

    // Soltar um arquivo na janela abre a imagem.
    ['dragover', 'drop'].forEach(type => {
      window.addEventListener(type, (event) => {
        event.preventDefault();
        if (type !== 'drop') return;

        const file = [...(event.dataTransfer?.files || [])].find(item => item.type.startsWith('image/'));
        if (file) globalEventBus.emit('iara:load-blob', { blob: file });
      });
    });
  }

  async export() {
    const blob = await this.stage?.exportBlob();
    if (!blob) {
      PajeToast.show({ type: 'warning', title: 'Nada para exportar', message: 'O palco está vazio.' });
      return;
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `iara-${Date.now()}.png`;
    link.click();
    URL.revokeObjectURL(url);

    PajeToast.show({
      type: 'success',
      title: 'Imagem exportada',
      message: iaraState.hasAdjustments ? 'Com os ajustes aplicados.' : link.download
    });
  }

  /* -------------------------------- layout -------------------------------- */

  applyTheme() {
    document.documentElement.setAttribute('data-theme', iaraState.get('theme'));
  }

  applyLayout() {
    this.root?.classList.toggle('is-gallery-hidden', !iaraState.get('galleryOpen'));
  }

  bindLayout() {
    iaraState.subscribe('theme', () => this.applyTheme());
    iaraState.subscribe('galleryOpen', () => this.applyLayout());

    globalEventBus.on('iara:window', (action) => {
      if (action === 'maximize') {
        this.root?.classList.toggle('is-maximized');
        return;
      }
      PajeToast.show({
        type: 'info',
        title: action === 'minimize' ? 'Minimizar' : 'Fechar',
        message: 'O gerenciador de janelas do Saci OS ainda será conectado.'
      });
    });
  }

  bindShortcuts() {
    window.addEventListener('keydown', (event) => {
      const target = event.target;
      const typing = target instanceof HTMLElement
        && (target.matches('input, textarea, select') || target.isContentEditable);

      const ctrl = event.ctrlKey || event.metaKey;

      if (ctrl && event.key === 'Enter') {
        event.preventDefault();
        return globalEventBus.emit('iara:generate', iaraState.get('settings'));
      }
      if (ctrl && event.key.toLowerCase() === 's') {
        event.preventDefault();
        return this.export();
      }
      if (event.key === 'F9') {
        event.preventDefault();
        return iaraState.toggle('galleryOpen');
      }

      if (typing) return;

      if (event.key === 'Escape' && this.generating) this.cancel();
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.iaraApp = new IaraApp();
});
