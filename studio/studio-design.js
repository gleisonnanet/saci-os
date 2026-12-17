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
  dockAngle: 135,
  dockC1: '#1e2433',
  dockC2: '#2a3347',
  dockOpacity: 0.78,
  dockBlur: 18,
  dockRadius: 18,
  dockBgImage: '',
  cursorStyle: 'system',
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
  updateDockAndCursorPreview();
}

function updateDockAndCursorPreview() {
  const dockPrev = document.getElementById('ds-dock-preview');
  const c1 = document.getElementById('ds-dock-c1');
  const c2 = document.getElementById('ds-dock-c2');
  const ang = document.getElementById('ds-dock-angle');
  const op = document.getElementById('ds-dock-opacity');
  const bl = document.getElementById('ds-dock-blur');
  const rd = document.getElementById('ds-dock-radius');
  if (dockPrev && c1) {
    c1.value = state.dockC1 || '#1e2433';
    c2.value = state.dockC2 || '#2a3347';
    ang.value = state.dockAngle;
    op.value = Math.round((state.dockOpacity ?? 0.78) * 100);
    bl.value = state.dockBlur;
    rd.value = state.dockRadius;
    document.getElementById('ds-dock-angle-val').textContent = `${state.dockAngle}°`;
    document.getElementById('ds-dock-op-val').textContent = `${op.value}%`;
    document.getElementById('ds-dock-blur-val').textContent = `${state.dockBlur}px`;
    document.getElementById('ds-dock-rad-val').textContent = `${state.dockRadius}px`;

    const hexToRgba = (h, a) => {
      const m = h.replace('#', '');
      const n = parseInt(m.length === 3 ? m.split('').map(x => x + x).join('') : m, 16);
      return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
    };
    const grad = `linear-gradient(${state.dockAngle}deg, ${hexToRgba(c1.value, state.dockOpacity)}, ${hexToRgba(c2.value, state.dockOpacity)})`;
    dockPrev.style.background = state.dockBgImage ? `${grad}, url('${state.dockBgImage}') center/cover no-repeat` : grad;
    dockPrev.style.backdropFilter = `blur(${state.dockBlur}px)`;
    dockPrev.style.borderRadius = `${state.dockRadius}px`;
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

  // Eventos do Dock (Gradiente Angular + Blur + Background)
  const dockC1 = document.getElementById('ds-dock-c1');
  const dockC2 = document.getElementById('ds-dock-c2');
  const dockAng = document.getElementById('ds-dock-angle');
  const dockOp = document.getElementById('ds-dock-opacity');
  const dockBl = document.getElementById('ds-dock-blur');
  const dockRd = document.getElementById('ds-dock-radius');
  const dockBgFile = document.getElementById('ds-dock-bg-file');
  const dockBgClear = document.getElementById('ds-dock-bg-clear');
  if (dockC1) {
    dockC1.oninput = () => { state.dockC1 = dockC1.value; syncAndPreview(); };
    dockC2.oninput = () => { state.dockC2 = dockC2.value; syncAndPreview(); };
    dockAng.oninput = () => { state.dockAngle = Number(dockAng.value); syncAndPreview(); };
    dockOp.oninput = () => { state.dockOpacity = Number(dockOp.value) / 100; syncAndPreview(); };
    dockBl.oninput = () => { state.dockBlur = Number(dockBl.value); syncAndPreview(); };
    dockRd.oninput = () => { state.dockRadius = Number(dockRd.value); syncAndPreview(); };
    dockBgFile.onchange = async () => {
      const f = dockBgFile.files[0];
      if (!f) return;
      const fd = new FormData();
      fd.append('file', f);
      const r = await fetch('/api/design-system/dock-bg', { method: 'POST', body: fd });
      if (r.ok) {
        const d = await r.json();
        state.dockBgImage = d.url;
        showToast('Imagem de fundo do Dock carregada!');
        syncAndPreview();
      }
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
