/**
 * Iara — Workflows
 *
 * Traduz os controles da interface para o fluxo no formato de API do ComfyUI.
 *
 * O fluxo base é o mesmo que a fábrica de ícones do Pajé já usa (krea2 turbo,
 * 8 passos): comprovadamente rápido — 512×512 em ~16 s no servidor de casa.
 */

const BASE_WORKFLOW = './workflows/text_to_image.json';

/** Tamanhos úteis; o lado precisa ser múltiplo de 8 para o espaço latente. */
export const SIZES = [
  { label: 'Quadrado 512', width: 512, height: 512 },
  { label: 'Quadrado 768', width: 768, height: 768 },
  { label: 'Quadrado 1024', width: 1024, height: 1024 },
  { label: 'Retrato 768×1024', width: 768, height: 1024 },
  { label: 'Paisagem 1024×768', width: 1024, height: 768 },
  { label: 'Amplo 1280×720', width: 1280, height: 720 }
];

/** Predefinições de estilo montadas sobre a identidade do Pajé. */
export const STYLES = [
  { id: 'livre', label: 'Livre', suffix: '' },
  {
    id: 'paje',
    label: 'Tribo',
    suffix: 'brazilian indigenous tribal geometric patterns, vivid orange and golden gradient, deep black background, bold flat vector shapes, high contrast'
  },
  { id: 'foto', label: 'Fotográfico', suffix: 'photographic, natural light, shallow depth of field, 50mm, highly detailed' },
  { id: 'ilustra', label: 'Ilustração', suffix: 'digital illustration, clean linework, flat colors, expressive composition' },
  { id: 'cinema', label: 'Cinematográfico', suffix: 'cinematic lighting, anamorphic, dramatic shadows, film grain, wide shot' }
];

export const DEFAULT_NEGATIVE =
  'blurry, low quality, watermark, signature, text, deformed, extra limbs, low contrast, jpeg artifacts';

export const DEFAULTS = {
  prompt: '',
  negative: DEFAULT_NEGATIVE,
  style: 'paje',
  width: 768,
  height: 768,
  steps: 8,
  cfg: 1,
  batch: 1,
  seed: null
};

let cached = null;

/** Carrega o fluxo base uma vez e reaproveita a estrutura. */
async function loadBase() {
  if (cached) return cached;

  const response = await fetch(BASE_WORKFLOW);
  if (!response.ok) throw new Error(`Não foi possível ler ${BASE_WORKFLOW}`);

  cached = await response.json();
  return cached;
}

export function randomSeed() {
  return Math.floor(Math.random() * 2 ** 31);
}

/** Junta o texto do usuário com o sufixo do estilo escolhido. */
export function composePrompt(prompt, styleId) {
  const style = STYLES.find(item => item.id === styleId);
  if (!style?.suffix) return prompt.trim();
  return prompt.trim() ? `${prompt.trim()}, ${style.suffix}` : style.suffix;
}

/**
 * Monta o fluxo pronto para enfileirar.
 * @param {typeof DEFAULTS & {seed: number}} settings
 */
export async function buildWorkflow(settings) {
  const base = await loadBase();
  // Cópia profunda: o fluxo base é reaproveitado entre gerações.
  const workflow = JSON.parse(JSON.stringify(base));

  workflow['4'].inputs.text = composePrompt(settings.prompt, settings.style);
  workflow['5'].inputs.text = settings.negative || '';
  workflow['6'].inputs.width = settings.width;
  workflow['6'].inputs.height = settings.height;
  workflow['6'].inputs.batch_size = Math.max(1, Math.min(4, settings.batch || 1));
  workflow['7'].inputs.seed = settings.seed;
  workflow['7'].inputs.steps = settings.steps;
  workflow['7'].inputs.cfg = settings.cfg;
  workflow['9'].inputs.filename_prefix = 'IaraStudio/iara';

  return workflow;
}
