import {
  GOOGLE_FONTS_SANS,
  GOOGLE_FONTS_MONO,
  HARMONY_MODES,
  SEED_PRESETS,
  isHarmoniousAccent,
  generateDesignTokens,
} from '/paje-ui/js/design-compiler.js';
import '/paje-ui/js/components/TriboFontPicker.js';
import '/paje-ui/js/components/TriboFilePicker.js';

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
  dockShape: 'perspective',
  dockTilt: 28,
  dockThickness: 8,
  dockWidth: 82,
  dockAnim: 'none',
  dockGradType: 'linear',
  dockAngle: 135,
  dockC1: '#1e2433',
  dockC2: '#2a3347',
  dockC3: '',
  dockOpacity: 0.78,
  dockBlur: 18,
  dockRadius: 18,
  dockBgImage: '',
  cursorStyle: 'graphite',
  cursorColor: '#E67E22',
  cursorSize: 32,
  iconTheme: 'default',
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

  if (fontSansSel?.setFonts) fontSansSel.setFonts(GOOGLE_FONTS_SANS);
  if (fontMonoSel?.setFonts) fontMonoSel.setFonts(GOOGLE_FONTS_MONO);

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
  updateDockAndCursorPreview();
}

function renderDockAnimLayer(layer, kind, accentHex) {
  if (!layer) return;
  if (kind === 'snake') {
    layer.innerHTML = `<div style="position:absolute;top:50%;left:0;width:45%;height:6px;margin-top:-3px;border-radius:999px;background:linear-gradient(90deg,transparent,${accentHex},#ffffff);box-shadow:0 0 14px ${accentHex};animation:dock-snake-run 2.4s linear infinite;"></div>`;
  } else if (kind === 'aquarium') {
    layer.innerHTML = `
      <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(6,182,212,.22),rgba(2,132,199,.38));"></div>
      <svg style="position:absolute;top:10px;left:0;width:28px;height:16px;animation:dock-fish-swim 6s linear infinite;" viewBox="0 0 36 20"><path d="M4 10 L11 4 L11 16 Z M10 10 C15 2, 27 2, 33 10 C27 18, 15 18, 10 10 Z" fill="#fbbf24"/><circle cx="26" cy="8" r="1.5" fill="#0f172a"/></svg>
      <svg style="position:absolute;bottom:10px;left:0;width:22px;height:13px;animation:dock-fish-swim 8.5s linear infinite reverse;" viewBox="0 0 36 20"><path d="M4 10 L11 4 L11 16 Z M10 10 C15 2, 27 2, 33 10 C27 18, 15 18, 10 10 Z" fill="#38bdf8"/><circle cx="26" cy="8" r="1.5" fill="#0f172a"/></svg>
      <span style="position:absolute;left:22%;bottom:0;width:6px;height:6px;border-radius:50%;border:1px solid rgba(255,255,255,.7);animation:dock-bubble-rise 2.8s ease-in infinite;"></span>
      <span style="position:absolute;left:64%;bottom:0;width:8px;height:8px;border-radius:50%;border:1px solid rgba(255,255,255,.65);animation:dock-bubble-rise 3.6s ease-in .9s infinite;"></span>
      <span style="position:absolute;left:82%;bottom:0;width:5px;height:5px;border-radius:50%;border:1px solid rgba(255,255,255,.6);animation:dock-bubble-rise 2.4s ease-in 1.4s infinite;"></span>`;
  } else if (kind === 'aurora') {
    layer.innerHTML = `<div style="position:absolute;inset:0;background:linear-gradient(120deg,${accentHex}55,#06b6d455,#8b5cf655,${accentHex}55);background-size:260% 260%;animation:dock-aurora-flow 5s ease infinite;"></div>`;
  } else if (kind === 'stars') {
    layer.innerHTML = `<div style="position:absolute;inset:0;background-image:radial-gradient(2px 2px at 18% 35%,#fff,transparent),radial-gradient(2px 2px at 42% 70%,#38bdf8,transparent),radial-gradient(1.5px 1.5px at 68% 30%,#fff,transparent),radial-gradient(2px 2px at 86% 65%,${accentHex},transparent);animation:dock-aurora-flow 4s ease infinite;"></div>`;
  } else {
    layer.innerHTML = '';
  }
}

function updateDockAndCursorPreview() {
  const dockPrev = document.getElementById('ds-dock-preview');
  const dockLip = document.getElementById('ds-dock-lip');
  const dockAnimLayer = document.getElementById('ds-dock-anim-layer');
  const shapeSel = document.getElementById('ds-dock-shape');
  const animSel = document.getElementById('ds-dock-anim');
  const tiltInp = document.getElementById('ds-dock-tilt');
  const thickInp = document.getElementById('ds-dock-thickness');
  const widthInp = document.getElementById('ds-dock-width');
  const c1 = document.getElementById('ds-dock-c1');
  const c2 = document.getElementById('ds-dock-c2');
  const ang = document.getElementById('ds-dock-angle');
  const op = document.getElementById('ds-dock-opacity');
  const bl = document.getElementById('ds-dock-blur');
  const rd = document.getElementById('ds-dock-radius');
  if (dockPrev && c1) {
    if (shapeSel) shapeSel.value = state.dockShape;
    if (animSel) animSel.value = state.dockAnim;
    if (tiltInp) tiltInp.value = state.dockTilt;
    if (thickInp) thickInp.value = state.dockThickness;
    if (widthInp) widthInp.value = state.dockWidth;
    c1.value = state.dockC1 || '#1e2433';
    c2.value = state.dockC2 || '#2a3347';
    ang.value = state.dockAngle;
    op.value = Math.round((state.dockOpacity ?? 0.78) * 100);
    bl.value = state.dockBlur;
    rd.value = state.dockRadius;
    const setTxt = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    setTxt('ds-dock-tilt-val', `${state.dockTilt}°`);
    setTxt('ds-dock-thick-val', `${state.dockThickness}px`);
    setTxt('ds-dock-width-val', `${state.dockWidth}%`);
    setTxt('ds-dock-angle-val', `${state.dockAngle}°`);
    setTxt('ds-dock-op-val', `${op.value}%`);
    setTxt('ds-dock-blur-val', `${state.dockBlur}px`);
    setTxt('ds-dock-rad-val', `${state.dockRadius}px`);

    const dockWrap = document.getElementById('ds-dock-wrap');
    const gradTypeEl = document.getElementById('ds-dock-grad-type');
    const c3El = document.getElementById('ds-dock-c3');
    const c3OnEl = document.getElementById('ds-dock-c3-on');
    if (gradTypeEl) gradTypeEl.value = state.dockGradType || 'linear';
    if (c3OnEl) c3OnEl.checked = !!state.dockC3;
    if (c3El && state.dockC3) c3El.value = state.dockC3;

    const hexToRgba = (h, a) => {
      const m = h.replace('#', '');
      const n = parseInt(m.length === 3 ? m.split('').map(x => x + x).join('') : m, 16);
      return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
    };
    const tintAlpha = state.dockBgImage ? Math.min(0.45, state.dockOpacity * 0.45) : state.dockOpacity;
    const stops = state.dockC3
      ? `${hexToRgba(c1.value, tintAlpha)}, ${hexToRgba(state.dockC3, tintAlpha)}, ${hexToRgba(c2.value, tintAlpha)}`
      : `${hexToRgba(c1.value, tintAlpha)}, ${hexToRgba(c2.value, tintAlpha)}`;
    const grad = state.dockGradType === 'radial'
      ? `radial-gradient(circle at center, ${stops})`
      : state.dockGradType === 'conic'
        ? `conic-gradient(from ${state.dockAngle}deg at 50% 50%, ${stops}, ${hexToRgba(c1.value, tintAlpha)})`
        : `linear-gradient(${state.dockAngle}deg, ${stops})`;
    dockPrev.style.background = state.dockBgImage ? `${grad}, url('${state.dockBgImage}') center/cover no-repeat` : grad;
    dockPrev.style.backdropFilter = `blur(${state.dockBlur}px)`;
    if (dockWrap) dockWrap.style.width = state.dockShape === 'full' ? '100%' : `${state.dockWidth}%`;
    dockPrev.style.width = '100%';
    const safeTilt = Math.max(0, Math.min(55, Number(state.dockTilt || 0)));
    // Geometria 3D real em trapézio (clip-path) sem rotateX: nunca corta nem distorce a barra ou os ícones!
    if (state.dockShape === 'perspective') {
      const insetPct = (safeTilt * 0.22).toFixed(2);
      dockPrev.style.transform = 'none';
      dockPrev.style.clipPath = `polygon(${insetPct}% 0%, ${(100 - Number(insetPct)).toFixed(2)}% 0%, 100% 100%, 0% 100%)`;
      dockPrev.style.borderRadius = `${Math.min(10, state.dockRadius)}px ${Math.min(10, state.dockRadius)}px 2px 2px`;
      dockPrev.style.height = `${34 + Math.round(safeTilt * 0.28)}px`;
    } else {
      dockPrev.style.transform = 'none';
      dockPrev.style.clipPath = 'none';
      dockPrev.style.borderRadius = state.dockShape === 'pill' ? '999px' : state.dockShape === 'full' ? '4px' : `${state.dockRadius}px`;
      dockPrev.style.height = '44px';
    }
    if (dockLip) {
      dockLip.style.height = state.dockShape === 'perspective' ? `${state.dockThickness}px` : '0px';
      dockLip.style.display = state.dockShape === 'perspective' && state.dockThickness > 0 ? 'block' : 'none';
    }
    renderDockAnimLayer(dockAnimLayer, state.dockAnim, state.seed);
  }

  const curPrev = document.getElementById('ds-cursor-preview');
  const curStyle = document.getElementById('ds-cursor-style');
  const curColor = document.getElementById('ds-cursor-color');
  const curSize = document.getElementById('ds-cursor-size');
  if (curPrev && curStyle) {
    const presetMap = { system: '#f8fafc', graphite: '#334155', snow: '#ffffff', lagoon: '#06b6d4', amber: '#f59e0b' };
    curStyle.value = state.cursorStyle;
    const fill = state.cursorStyle === 'custom' ? state.cursorColor : (presetMap[state.cursorStyle] || '#f8fafc');
    curColor.value = fill;
    curSize.value = state.cursorSize;
    document.getElementById('ds-cursor-size-val').textContent = `${state.cursorSize}px`;
    const sz = Math.min(36, Math.max(18, Math.round(state.cursorSize * 0.85)));
    curPrev.innerHTML = `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24"><path d="M4 2 L4 20 L9 15 L13 22 L16 20.5 L12 13.5 L19 13.5 Z" fill="${fill}" stroke="#0f172a" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
  }
}

async function loadInstalledIcons() {
  const box = document.getElementById('ds-icon-installed');
  if (!box) return;
  try {
    const r = await fetch('/api/studio/icons/installed');
    if (!r.ok) return;
    const d = await r.json();
    if (!d.themes.length) {
      box.innerHTML = 'Nenhum pacote externo baixado ainda (usando ícones padrão do Tribo OS).';
      return;
    }
    box.innerHTML = `<strong>Baixados na ISO:</strong> ` + d.themes.map(t => {
      const act = t.slug === d.active;
      return `<button type="button" data-act-icon="${t.slug}" style="margin:3px 4px 0 0;padding:2px 8px;border-radius:999px;font-size:11px;border:1px solid ${act ? '#38bdf8' : '#334155'};background:${act ? 'rgba(56,189,248,.2)' : '#0f172a'};color:#e2e8f0;cursor:pointer;min-height:0;">${act ? '★ ' : ''}${t.name} (${t.files})</button>`;
    }).join('');
    box.querySelectorAll('[data-act-icon]').forEach(btn => {
      btn.onclick = async () => {
        const slug = btn.dataset.actIcon;
        await fetch('/api/studio/icons/activate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug }) });
        state.iconTheme = slug;
        showToast(`Tema de ícones "${slug}" definido como padrão na ISO!`);
        loadInstalledIcons();
      };
    });
  } catch {}
}

async function searchOpenDesktopIcons(query) {
  const box = document.getElementById('ds-icon-results');
  if (!box) return;
  box.innerHTML = '<small class="st-muted">Buscando no OpenDesktop (KDE Store / GNOME-Look)…</small>';
  try {
    const r = await fetch('/api/studio/icons/search?q=' + encodeURIComponent(query || ''));
    const d = await r.json();
    if (!r.ok) throw Error(d.detail || 'Erro na busca');
    if (!d.items.length) {
      box.innerHTML = '<small class="st-muted">Nenhum tema encontrado para esta busca.</small>';
      return;
    }
    box.innerHTML = '';
    for (const item of d.items) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;align-items:center;padding:6px;border:1px solid #1e293b;border-radius:8px;background:#0f172a;';
      row.innerHTML = `
        <img src="${item.preview}" alt="" style="width:44px;height:36px;object-fit:cover;border-radius:5px;background:#1e293b;flex-shrink:0;" onerror="this.style.display='none'">
        <div style="flex:1;min-width:0;font-size:11px;">
          <strong style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#f1f5f9;">${item.name}</strong>
          <small style="color:#94a3b8;">${item.author || 'OpenDesktop'} · ${item.downloads} dl</small>
        </div>
        <button type="button" class="st-btn primary" style="font-size:10px;padding:4px 8px;min-height:0;">Baixar</button>
      `;
      const btn = row.querySelector('button');
      btn.onclick = async () => {
        btn.disabled = true;
        btn.textContent = 'Baixando…';
        try {
          const ir = await fetch('/api/studio/icons/install', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: item.name, download_url: item.download_url, author: item.author, preview: item.preview }),
          });
          const idata = await ir.json();
          if (!ir.ok) throw Error(idata.detail || 'Falha');
          btn.textContent = '✓ Na ISO';
          showToast(`Tema "${item.name}" baixado e pronto para o build da ISO!`);
          loadInstalledIcons();
        } catch (err) {
          btn.disabled = false;
          btn.textContent = 'Baixar';
          showToast('Erro: ' + err.message);
        }
      };
      box.append(row);
    }
  } catch (err) {
    box.innerHTML = `<small style="color:#f87171;">${err.message}</small>`;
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

  // Eventos do Dock (Perspectiva 3D + Espessura + Largura + Gradiente + Animação + Background)
  const dockShape = document.getElementById('ds-dock-shape');
  const dockAnim = document.getElementById('ds-dock-anim');
  const dockTilt = document.getElementById('ds-dock-tilt');
  const dockThick = document.getElementById('ds-dock-thickness');
  const dockWidth = document.getElementById('ds-dock-width');
  const dockGradType = document.getElementById('ds-dock-grad-type');
  const dockC1 = document.getElementById('ds-dock-c1');
  const dockC2 = document.getElementById('ds-dock-c2');
  const dockC3 = document.getElementById('ds-dock-c3');
  const dockC3On = document.getElementById('ds-dock-c3-on');
  const dockAng = document.getElementById('ds-dock-angle');
  const dockOp = document.getElementById('ds-dock-opacity');
  const dockBl = document.getElementById('ds-dock-blur');
  const dockRd = document.getElementById('ds-dock-radius');
  const dockBgFile = document.getElementById('ds-dock-bg-file');
  const dockBgClear = document.getElementById('ds-dock-bg-clear');
  if (dockC1) {
    if (dockShape) dockShape.onchange = () => { state.dockShape = dockShape.value; syncAndPreview(); };
    if (dockAnim) dockAnim.onchange = () => { state.dockAnim = dockAnim.value; syncAndPreview(); };
    if (dockGradType) dockGradType.onchange = () => { state.dockGradType = dockGradType.value; syncAndPreview(); };
    if (dockTilt) dockTilt.oninput = () => { state.dockTilt = Number(dockTilt.value); syncAndPreview(); };
    if (dockThick) dockThick.oninput = () => { state.dockThickness = Number(dockThick.value); syncAndPreview(); };
    if (dockWidth) dockWidth.oninput = () => { state.dockWidth = Number(dockWidth.value); syncAndPreview(); };
    dockC1.oninput = () => { state.dockC1 = dockC1.value; syncAndPreview(); };
    dockC2.oninput = () => { state.dockC2 = dockC2.value; syncAndPreview(); };
    if (dockC3On) dockC3On.onchange = () => { state.dockC3 = dockC3On.checked ? (dockC3?.value || '#3b82f6') : ''; syncAndPreview(); };
    if (dockC3) dockC3.oninput = () => { if (dockC3On) dockC3On.checked = true; state.dockC3 = dockC3.value; syncAndPreview(); };
    dockAng.oninput = () => { state.dockAngle = Number(dockAng.value); syncAndPreview(); };
    dockOp.oninput = () => { state.dockOpacity = Number(dockOp.value) / 100; syncAndPreview(); };
    dockBl.oninput = () => { state.dockBlur = Number(dockBl.value); syncAndPreview(); };
    dockRd.oninput = () => { state.dockRadius = Number(dockRd.value); syncAndPreview(); };
    dockBgFile.onchange = async () => {
      const f = dockBgFile.files[0];
      if (!f) return;
      // Prévia imediata via DataURL + upload persistente com cache-bust
      const reader = new FileReader();
      reader.onload = () => { state.dockBgImage = String(reader.result || ''); syncAndPreview(); };
      reader.readAsDataURL(f);
      const fd = new FormData();
      fd.append('file', f);
      try {
        const r = await fetch('/api/design-system/dock-bg', { method: 'POST', body: fd });
        if (r.ok) {
          const d = await r.json();
          state.dockBgImage = `${d.url}?t=${Date.now()}`;
          showToast('Imagem de fundo do Dock aplicada!');
          syncAndPreview();
        }
      } catch {}
    };
    dockBgClear.onclick = () => { state.dockBgImage = ''; syncAndPreview(); };
  }

  // Eventos do Mouse / Ponteiro
  const curStyle = document.getElementById('ds-cursor-style');
  const curColor = document.getElementById('ds-cursor-color');
  const curSize = document.getElementById('ds-cursor-size');
  if (curStyle) {
    curStyle.onchange = () => { state.cursorStyle = curStyle.value; syncAndPreview(); };
    curColor.oninput = () => { state.cursorStyle = 'custom'; state.cursorColor = curColor.value; syncAndPreview(); };
    curSize.oninput = () => { state.cursorSize = Number(curSize.value); syncAndPreview(); };
  }

  // Eventos dos Ícones OpenDesktop
  const iconSearchInp = document.getElementById('ds-icon-search');
  const btnIconSearch = document.getElementById('btn-icon-search');
  if (btnIconSearch) {
    btnIconSearch.onclick = () => searchOpenDesktopIcons(iconSearchInp.value);
    iconSearchInp.onkeydown = (e) => { if (e.key === 'Enter') searchOpenDesktopIcons(iconSearchInp.value); };
    loadInstalledIcons();
  }

  syncAndPreview();
}

init();
