/**
 * Iara — Gallery
 *
 * Histórico de gerações. Guarda só os metadados e a referência do arquivo: os
 * bytes continuam no ComfyUI e são buscados pela ponte quando preciso — o
 * localStorage não aguentaria as imagens.
 */

const KEY = 'iara_gallery';
const LIMIT = 60;

export class Gallery {
  read() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '[]');
    } catch {
      return [];
    }
  }

  write(items) {
    localStorage.setItem(KEY, JSON.stringify(items.slice(0, LIMIT)));
  }

  async all() {
    return this.read();
  }

  /** @param {{image: object, settings: object, promptId: string}} entry */
  async add({ image, settings, promptId }) {
    const items = this.read();
    const record = {
      id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      image,
      promptId,
      prompt: settings.prompt,
      negative: settings.negative,
      style: settings.style,
      width: settings.width,
      height: settings.height,
      steps: settings.steps,
      cfg: settings.cfg,
      seed: settings.seed,
      date: new Date().toISOString(),
      starred: false
    };

    items.unshift(record);
    this.write(items);
    return record;
  }

  async get(id) {
    return this.read().find(item => item.id === id) || null;
  }

  async toggleStar(id) {
    const items = this.read();
    const item = items.find(entry => entry.id === id);
    if (!item) return false;

    item.starred = !item.starred;
    this.write(items);
    return item.starred;
  }

  async remove(id) {
    this.write(this.read().filter(item => item.id !== id));
  }

  async clear() {
    const count = this.read().length;
    this.write([]);
    return count;
  }
}

export const gallery = new Gallery();
