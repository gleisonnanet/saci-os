import {
  GOOGLE_FONTS_SANS,
  GOOGLE_FONTS_MONO,
  HARMONY_MODES,
  SEED_PRESETS,
  isHarmoniousAccent,
  generateDesignTokens,
} from '/paje-ui/js/design-compiler.js';

const toastEl = document.getElementById('st-toast');
function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.className = 'st-toast show';
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { toastEl.className = 'st-toast'; }, 3500);
}

const state = {
  seed: '#E67E22',
  harmony: 'tonal_spot',
  radius: 10,
  fontSans: 'Inter',
  fontMono: 'JetBrains Mono',
  accentOverride: '',
  theme: 'dark',
};

const dsFrame = document.getElementById('datasheet-frame');
const seedColor = document.getElementById('ds-seed-color');
const seedHex = document.getElementById('ds-seed-hex');
const seedPresetsBox = document.getElementById('ds-seed-presets');
const harmonySel = document.getElementById('ds-harmony');
const harmonyDesc = document.getElementById('ds-harmony-desc');
const accentPresetsBox = document.getElementById('ds-accent-presets');
const genPaletteBox = document.getElementById('ds-generated-palette');
const wcagBadge = document.getElementById('ds-wcag-badge');
const wcagDetails = document.getElementById('ds-wcag-details');
const fontSansSel = document.getElementById('ds-font-sans');
const fontMonoSel = document.getElementById('ds-font-mono');
const radiusSlider = document.getElementById('ds-radius');
const radiusVal = document.getElementById('ds-radius-val');
const btnCompile = document.getElementById('btn-compile-ds');
const btnTheme = document.getElementById('btn-ds-theme');
const btnModeVisual = document.getElementById('btn-mode-visual');
const btnModeCss = document.getElementById('btn-mode-css');
const visualPanel = document.getElementById('ds-visual-panel');
const cssPanel = document.getElementById('ds-css-panel');
const cssFileSel = document.getElementById('ds-css-file');
const cssEditor = document.getElementById('elements-css-editor');
const btnSaveCss = document.getElementById('btn-save-elements-css');

function populateSelects() {
  if (!harmonySel) return;
  harmonySel.innerHTML = '';
  for (const m of HARMONY_MODES) harmonySel.add(new Option(m.label, m.id));

  fontSansSel.innerHTML = '';
  for (const f of GOOGLE_FONTS_SANS) fontSansSel.add(new Option(f.name, f.name));

  fontMonoSel.innerHTML = '';
  for (const f of GOOGLE_FONTS_MONO) fontMonoSel.add(new Option(f.name, f.name));

  seedPresetsBox.innerHTML = '';
  for (const p of SEED_PRESETS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = `${p.name} (${p.hex})`;
    b.style.cssText = `width:26px;height:26px;border-radius:50%;border:2px solid rgba(255,255,255,.25);background:${p.hex};cursor:pointer;padding:0;min-height:0;`;
    b.onclick = () => {
      state.seed = p.hex;
      state.accentOverride = '';
      syncAndPreview();
    };
    seedPresetsBox.append(b);
  }
}

function renderAccentSwatches() {
  accentPresetsBox.innerHTML = '';
  const autoBtn = document.createElement('button');
  autoBtn.type = 'button';
  autoBtn.textContent = 'Auto';
  autoBtn.style.cssText = `font-size:11px;padding:3px 8px;border-radius:999px;border:1px solid ${!state.accentOverride ? '#38bdf8' : '#334155'};background:${!state.accentOverride ? 'rgba(56,189,248,.2)' : '#0f172a'};color:#e2e8f0;cursor:pointer;min-height:0;`;
  autoBtn.onclick = () => { state.accentOverride = ''; syncAndPreview(); };
  accentPresetsBox.append(autoBtn);

  for (const p of SEED_PRESETS) {
    const allowed = isHarmoniousAccent(state.seed, p.hex, state.harmony);
    const b = document.createElement('button');
    b.type = 'button';
    b.disabled = !allowed;
    b.title = allowed
      ? `${p.name} — Harmônico com ${state.seed}`
      : `${p.name} — Desabilitado pela Teoria das Cores (${state.harmony})`;
    const active = state.accentOverride.toUpperCase() === p.hex.toUpperCase();
    b.style.cssText = `width:26px;height:26px;border-radius:6px;border:2px solid ${active ? '#fff' : 'rgba(255,255,255,.2)'};background:${p.hex};opacity:${allowed ? '1' : '0.18'};cursor:${allowed ? 'pointer' : 'not-allowed'};padding:0;min-height:0;position:relative;`;
    if (allowed) {
      b.onclick = () => { state.accentOverride = p.hex; syncAndPreview(); };
    }
    accentPresetsBox.append(b);
  }
}

function syncAndPreview() {
  seedColor.value = state.seed;
  seedHex.value = state.seed;
  harmonySel.value = state.harmony;
  fontSansSel.value = state.fontSans;
  fontMonoSel.value = state.fontMono;
  radiusSlider.value = state.radius;
  radiusVal.textContent = `${state.radius}px`;

  const modeMeta = HARMONY_MODES.find(m => m.id === state.harmony);
  harmonyDesc.textContent = modeMeta ? modeMeta.desc : '';

  renderAccentSwatches();
  const compiled = generateDesignTokens(state);
  window._lastCompiledDS = compiled;

  // Renderiza swatches gerados
  const pal = state.theme === 'light' ? compiled.light : compiled.dark;
  const items = [
    ['Primária', pal.primary],
    ['Secundária', pal.secondary],
    ['Terciária', pal.tertiary],
    ['Fundo', pal.bg],
    ['Superfície', pal.surface],
    ['Sup. Alt', pal.surfaceAlt],
    ['Borda', pal.border],
    ['Texto', pal.text],
  ];
  genPaletteBox.innerHTML = items.map(([lbl, hex]) => `
    <div style="text-align:center;font-size:10px;">
      <div style="height:22px;border-radius:5px;background:${hex};border:1px solid rgba(255,255,255,.15);margin-bottom:3px;" title="${hex}"></div>
      <div style="color:#cbd5e1">${lbl}</div>
    </div>
  `).join('');

  // WCAG Contraste
  const minRatio = Math.min(compiled.wcag.darkPrimaryText, compiled.wcag.lightPrimaryText);
  const passAAA = minRatio >= 7;
  const passAA = minRatio >= 4.5;
  wcagBadge.textContent = passAAA ? `WCAG AAA (${minRatio}:1)` : passAA ? `WCAG AA (${minRatio}:1)` : `Contraste ${minRatio}:1`;
  wcagBadge.style.background = passAA ? 'rgba(34,197,94,.16)' : 'rgba(245,158,11,.2)';
  wcagBadge.style.color = passAA ? '#4ade80' : '#fbbf24';
  wcagDetails.innerHTML = `
    <div>Dark: Primária/Texto <strong>${compiled.wcag.darkPrimaryText}:1</strong> · Fundo/Texto <strong>${compiled.wcag.darkSurfaceText}:1</strong></div>
    <div>Light: Primária/Texto <strong>${compiled.wcag.lightPrimaryText}:1</strong> · Fundo/Texto <strong>${compiled.wcag.lightSurfaceText}:1</strong></div>
  `;

  // Envia preview ao vivo para o iframe do Datasheet
  if (dsFrame && dsFrame.contentWindow) {
    dsFrame.contentWindow.postMessage({
      type: 'tribo-ds-preview',
      googleFontsImport: compiled.googleFontsImport,
      cssBlock: compiled.cssBlock,
      theme: state.theme,
    }, '*');
  }
}

async function loadSelectedCssFile() {
  if (!cssFileSel || !cssEditor) return;
  const r = await fetch(`/api/studio/ds-css/${encodeURIComponent(cssFileSel.value)}`);
  if (r.ok) {
    const d = await r.json();
    cssEditor.value = d.content || '';
  }
}

async function init() {
  if (!seedColor) return;
  populateSelects();

  try {
    const r = await fetch('/api/design-system/config');
    if (r.ok) {
      const d = await r.json();
      Object.assign(state, d.config || {});
    }
  } catch {}

  seedColor.oninput = () => { state.seed = seedColor.value.toUpperCase(); state.accentOverride = ''; syncAndPreview(); };
  seedHex.onchange = () => {
    const v = seedHex.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) { state.seed = v.toUpperCase(); state.accentOverride = ''; syncAndPreview(); }
  };
  harmonySel.onchange = () => { state.harmony = harmonySel.value; state.accentOverride = ''; syncAndPreview(); };
  fontSansSel.onchange = () => { state.fontSans = fontSansSel.value; syncAndPreview(); };
  fontMonoSel.onchange = () => { state.fontMono = fontMonoSel.value; syncAndPreview(); };
  radiusSlider.oninput = () => { state.radius = Number(radiusSlider.value); syncAndPreview(); };

  btnTheme.onclick = () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    syncAndPreview();
  };

  btnModeVisual.onclick = () => {
    btnModeVisual.classList.add('primary');
    btnModeCss.classList.remove('primary');
    visualPanel.style.display = 'grid';
    cssPanel.style.display = 'none';
  };
  btnModeCss.onclick = () => {
    btnModeCss.classList.add('primary');
    btnModeVisual.classList.remove('primary');
    visualPanel.style.display = 'none';
    cssPanel.style.display = 'flex';
    loadSelectedCssFile();
  };
  cssFileSel.onchange = loadSelectedCssFile;

  btnSaveCss.onclick = async () => {
    const fname = cssFileSel.value;
    const r = await fetch(`/api/studio/ds-css/${encodeURIComponent(fname)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: cssEditor.value }),
    });
    if (r.ok) {
      showToast(`${fname} salvo! Datasheet atualizado.`);
      dsFrame.src = `/datasheet?t=${Date.now()}`;
    }
  };

  btnCompile.onclick = async () => {
    const compiled = window._lastCompiledDS || generateDesignTokens(state);
    const r = await fetch('/api/design-system/compile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: compiled.config, css_block: compiled.cssBlock }),
    });
    if (r.ok) {
      showToast('Design System compilado e aplicado em tokens.css do Tribo OS!');
      dsFrame.src = `/datasheet?t=${Date.now()}`;
    } else {
      showToast('Erro ao compilar Design System.');
    }
  };

  dsFrame.addEventListener('load', () => syncAndPreview());
  syncAndPreview();
}

init();
