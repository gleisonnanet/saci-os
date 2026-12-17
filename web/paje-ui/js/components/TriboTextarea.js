/**
 * TriboTextarea — Substituição global de <textarea> pelo Monaco Editor (Markdown)
 * com corretor ortográfico multilíngue em tempo real (Hunspell via /api/paje/spell),
 * menu de contexto no botão direito com sugestões + dicionário pessoal e barra
 * lateral retrátil ao passar o mouse (idiomas simultâneos + atalhos Markdown).
 */

const SPELL_PREF_KEY = 'tribo_spell_langs';
const SPELL_ON_KEY = 'tribo_spell_enabled';
const MONACO_VS_PATH = '/paje-ui/vendor/vs';

let monacoPromise = null;
let spellMetaPromise = null;
let activeSpellMenu = null;

function closeSpellMenu() {
  if (activeSpellMenu) {
    activeSpellMenu.remove();
    activeSpellMenu = null;
  }
}

document.addEventListener('pointerdown', (e) => {
  if (activeSpellMenu && !activeSpellMenu.contains(e.target)) closeSpellMenu();
}, true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeSpellMenu();
}, true);

function ensureTextareaStyle() {
  if (document.querySelector('link[href*="tribo-textarea.css"], link[href*="paje.css"]')) return;
  if (document.getElementById('tribo-textarea-link')) return;
  const link = document.createElement('link');
  link.id = 'tribo-textarea-link';
  link.rel = 'stylesheet';
  link.href = '/paje-ui/css/tribo-textarea.css';
  (document.head || document.documentElement).appendChild(link);
}

function loadMonaco() {
  if (window.monaco?.editor) return Promise.resolve(window.monaco);
  if (monacoPromise) return monacoPromise;

  monacoPromise = new Promise((resolve, reject) => {
    const startAmd = () => {
      try {
        window.require.config({ paths: { vs: MONACO_VS_PATH } });
        window.MonacoEnvironment = {
          getWorkerUrl: () => `data:text/javascript;charset=utf-8,${encodeURIComponent(`
            self.MonacoEnvironment = { baseUrl: '${location.origin}/paje-ui/vendor/' };
            importScripts('${location.origin}${MONACO_VS_PATH}/base/worker/workerMain.js');
          `)}`
        };
        window.require(['vs/editor/editor.main'], () => {
          if (window.monaco?.editor) resolve(window.monaco);
          else reject(new Error('Monaco não inicializou'));
        }, reject);
      } catch (err) {
        reject(err);
      }
    };

    if (typeof window.require === 'function' && window.require.config) {
      startAmd();
      return;
    }

    const script = document.createElement('script');
    script.src = `${MONACO_VS_PATH}/loader.js`;
    script.async = true;
    script.onload = startAmd;
    script.onerror = () => reject(new Error('Falha ao carregar Monaco loader.js'));
    (document.head || document.documentElement).appendChild(script);
  }).catch((err) => {
    monacoPromise = null;
    throw err;
  });

  return monacoPromise;
}

function loadSpellMeta() {
  if (spellMetaPromise) return spellMetaPromise;
  spellMetaPromise = fetch('/api/paje/spell/languages', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : { available: false, languages: [], default: '' }))
    .catch(() => ({ available: false, languages: [], default: '' }));
  return spellMetaPromise;
}

function getSelectedLanguages(meta) {
  const avail = new Set((meta.languages || []).map((l) => l.id));
  try {
    const saved = JSON.parse(localStorage.getItem(SPELL_PREF_KEY) || 'null');
    if (Array.isArray(saved) && saved.length) {
      const valid = saved.filter((id) => avail.has(id));
      if (valid.length) return valid;
    }
  } catch {}
  // Padrão: idioma do sistema operacional + inglês para escrita bilíngue fluida
  const sysLang = (document.documentElement.lang || navigator.language || 'pt-BR').replace('-', '_');
  const picked = [];
  if (avail.has(sysLang)) picked.push(sysLang);
  else if (meta.default && avail.has(meta.default)) picked.push(meta.default);
  if (avail.has('en_US') && !picked.includes('en_US')) picked.push('en_US');
  if (!picked.length && meta.languages?.length) picked.push(meta.languages[0].id);
  return picked;
}

function saveSelectedLanguages(langs) {
  try { localStorage.setItem(SPELL_PREF_KEY, JSON.stringify(langs)); } catch {}
}

function isSpellEnabled() {
  try { return localStorage.getItem(SPELL_ON_KEY) !== '0'; } catch { return true; }
}

function setSpellEnabled(on) {
  try { localStorage.setItem(SPELL_ON_KEY, on ? '1' : '0'); } catch {}
}

function currentMonacoTheme() {
  const theme = document.documentElement.dataset.theme || 'dark';
  return theme === 'light' ? 'vs' : 'vs-dark';
}

function shouldUpgradeTextarea(el) {
  if (!el || el.tagName !== 'TEXTAREA') return false;
  if (el.dataset?.nativeTextarea === '1') return false;
  if (el.closest('.monaco-editor, .tribo-editor-wrap')) return false;
  if (el.hasAttribute('hidden')) return false;
  return true;
}

function applyMarkdownAction(editor, action) {
  const sel = editor.getSelection();
  const model = editor.getModel();
  if (!sel || !model) return;
  const text = model.getValueInRange(sel);
  let replacement = text;
  if (action === 'bold') replacement = `**${text || 'negrito'}**`;
  else if (action === 'italic') replacement = `*${text || 'itálico'}*`;
  else if (action === 'h2') replacement = `## ${text || 'Título'}`;
  else if (action === 'list') replacement = (text || 'Item').split('\n').map((l) => `- ${l}`).join('\n');
  else if (action === 'code') replacement = text.includes('\n') ? `\`\`\`\n${text}\n\`\`\`` : `\`${text || 'código'}\``;
  editor.executeEdits('tribo-md', [{ range: sel, text: replacement, forceMoveMarkers: true }]);
  editor.focus();
}

function showSpellContextMenu(clientX, clientY, issue, editor, onRecheck) {
  closeSpellMenu();
  const menu = document.createElement('div');
  menu.className = 'tribo-spell-menu';
  menu.setAttribute('role', 'menu');

  const head = document.createElement('div');
  head.className = 'tribo-spell-menu-head';
  head.textContent = `Ortografia: "${issue.word}"`;
  menu.appendChild(head);

  const suggestions = issue.suggestions || [];
  if (suggestions.length) {
    for (const sug of suggestions.slice(0, 7)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tribo-spell-menu-btn';
      btn.textContent = sug;
      btn.onclick = () => {
        editor.executeEdits('tribo-spell', [{
          range: {
            startLineNumber: issue.line,
            startColumn: issue.startCol,
            endLineNumber: issue.line,
            endColumn: issue.endCol,
          },
          text: sug,
          forceMoveMarkers: true,
        }]);
        closeSpellMenu();
        editor.focus();
        onRecheck();
      };
      menu.appendChild(btn);
    }
  } else {
    const none = document.createElement('div');
    none.className = 'tribo-spell-menu-head';
    none.style.border = '0';
    none.textContent = 'Sem sugestões automáticas';
    menu.appendChild(none);
  }

  const sep = document.createElement('div');
  sep.className = 'tribo-spell-menu-sep';
  menu.appendChild(sep);

  const learnBtn = document.createElement('button');
  learnBtn.type = 'button';
  learnBtn.className = 'tribo-spell-menu-btn';
  learnBtn.textContent = `+ Adicionar "${issue.word}" ao dicionário`;
  learnBtn.onclick = async () => {
    closeSpellMenu();
    try {
      await fetch('/api/paje/spell/learn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ word: issue.word }),
      });
    } catch {}
    onRecheck();
  };
  menu.appendChild(learnBtn);

  document.body.appendChild(menu);
  const rect = menu.getBoundingClientRect();
  const left = Math.max(8, Math.min(window.innerWidth - rect.width - 8, clientX));
  const top = Math.max(8, Math.min(window.innerHeight - rect.height - 8, clientY));
  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
  activeSpellMenu = menu;
}

async function mountMonacoForTextarea(ta) {
  if (ta._triboEditorMounting || ta._triboEditorWrap) return;
  ta._triboEditorMounting = true;
  ensureTextareaStyle();

  const rows = Math.max(4, Number(ta.getAttribute('rows')) || 5);
  const computedH = Math.max(124, Math.min(380, rows * 24 + 24));

  const wrap = document.createElement('div');
  wrap.className = 'tribo-editor-wrap';
  wrap.style.minHeight = `${computedH}px`;

  const host = document.createElement('div');
  host.className = 'tribo-editor-host';
  host.style.height = `${computedH}px`;

  const rail = document.createElement('div');
  rail.className = 'tribo-editor-rail';
  rail.innerHTML = `
    <button type="button" class="tribo-editor-rail-pill" title="Ferramentas Markdown &amp; Ortografia">
      <span>MD</span>
      <span data-lang-summary>PT</span>
      <span class="tribo-editor-rail-badge" data-err-badge hidden>0</span>
    </button>
    <div class="tribo-editor-drawer">
      <div style="display:flex;align-items:center;justify-content:space-between;font-weight:700;">
        <span>Markdown</span>
        <label style="display:inline-flex;align-items:center;gap:4px;font-weight:500;cursor:pointer;">
          <input type="checkbox" data-spell-toggle style="width:13px;height:13px;">
          <span>Ortografia</span>
        </label>
      </div>
      <div class="tribo-editor-md-bar">
        <button type="button" class="tribo-editor-md-btn" data-md="bold" title="Negrito">B</button>
        <button type="button" class="tribo-editor-md-btn" data-md="italic" title="Itálico"><em>I</em></button>
        <button type="button" class="tribo-editor-md-btn" data-md="h2" title="Título">H2</button>
        <button type="button" class="tribo-editor-md-btn" data-md="list" title="Lista">•</button>
        <button type="button" class="tribo-editor-md-btn" data-md="code" title="Código">&lt;/&gt;</button>
      </div>
      <div style="display:grid;gap:4px;">
        <span style="font-size:10.5px;opacity:.75;">Idiomas de correção (múltiplos):</span>
        <div class="tribo-editor-langs" data-langs-box></div>
      </div>
    </div>
  `;

  wrap.append(host, rail);
  ta.setAttribute('data-tribo-upgraded', '1');
  ta.insertAdjacentElement('afterend', wrap);
  ta._triboEditorWrap = wrap;

  const langSummary = rail.querySelector('[data-lang-summary]');
  const errBadge = rail.querySelector('[data-err-badge]');
  const spellToggle = rail.querySelector('[data-spell-toggle]');
  const langsBox = rail.querySelector('[data-langs-box]');
  const pill = rail.querySelector('.tribo-editor-rail-pill');
  pill.onclick = () => rail.classList.toggle('is-open');

  let monaco;
  try {
    monaco = await loadMonaco();
  } catch {
    // Fallback limpo: se Monaco falhar, restaura o textarea nativo sem quebrar a tela
    wrap.remove();
    delete ta._triboEditorWrap;
    ta.removeAttribute('data-tribo-upgraded');
    ta._triboEditorMounting = false;
    return;
  }

  const editor = monaco.editor.create(host, {
    value: ta.value || '',
    language: ta.dataset.language || 'markdown',
    theme: currentMonacoTheme(),
    wordWrap: 'on',
    minimap: { enabled: false },
    lineNumbers: 'off',
    glyphMargin: false,
    folding: false,
    lineDecorationsWidth: 8,
    lineNumbersMinChars: 0,
    scrollBeyondLastLine: false,
    automaticLayout: true,
    fixedOverflowWidgets: true,
    autoClosingBrackets: 'never',
    autoClosingQuotes: 'never',
    autoSurround: 'never',
    autoIndent: 'none',
    hover: { above: true, sticky: true, delay: 250 },
    readOnly: !!ta.readOnly || !!ta.disabled,
    fontSize: 13.5,
    padding: { top: 10, bottom: 10 },
    renderLineHighlight: 'none',
    overviewRulerLanes: 0,
    contextmenu: true,
  });

  // Botões rápidos de Markdown
  rail.querySelectorAll('[data-md]').forEach((b) => {
    b.onclick = () => applyMarkdownAction(editor, b.dataset.md);
  });

  // Estado de ortografia multilíngue
  const meta = await loadSpellMeta();
  let activeLangs = getSelectedLanguages(meta);
  let spellOn = isSpellEnabled();
  let currentIssues = [];
  let checkTimer = null;

  const updateLangSummary = () => {
    langSummary.textContent = !spellOn
      ? 'OFF'
      : activeLangs.length
        ? activeLangs.map((l) => l.split('_')[0].toUpperCase()).slice(0, 3).join('+')
        : '—';
  };

  spellToggle.checked = spellOn;
  spellToggle.onchange = () => {
    spellOn = spellToggle.checked;
    setSpellEnabled(spellOn);
    updateLangSummary();
    scheduleSpellCheck(50);
  };

  const renderLangChips = () => {
    langsBox.replaceChildren();
    if (!meta.languages?.length) {
      langsBox.textContent = 'Nenhum dicionário instalado';
      return;
    }
    for (const lang of meta.languages) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'tribo-editor-lang-chip';
      chip.textContent = lang.id.replace('_', '-');
      chip.title = lang.label;
      chip.setAttribute('aria-pressed', String(activeLangs.includes(lang.id)));
      chip.onclick = () => {
        if (activeLangs.includes(lang.id)) {
          if (activeLangs.length > 1) activeLangs = activeLangs.filter((x) => x !== lang.id);
        } else {
          activeLangs = [...activeLangs, lang.id];
        }
        saveSelectedLanguages(activeLangs);
        renderLangChips();
        updateLangSummary();
        scheduleSpellCheck(80);
      };
      langsBox.appendChild(chip);
    }
  };
  renderLangChips();
  updateLangSummary();

  const runSpellCheck = async () => {
    const model = editor.getModel();
    if (!model) return;
    if (!spellOn || !meta.available || !activeLangs.length) {
      currentIssues = [];
      monaco.editor.setModelMarkers(model, 'tribo-spell', []);
      errBadge.hidden = true;
      return;
    }
    const text = model.getValue();
    if (!text.trim()) {
      currentIssues = [];
      monaco.editor.setModelMarkers(model, 'tribo-spell', []);
      errBadge.hidden = true;
      return;
    }
    try {
      const res = await fetch('/api/paje/spell/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, languages: activeLangs }),
      });
      if (!res.ok) return;
      const data = await res.json();
      currentIssues = data.issues || [];
      const markers = currentIssues.map((it) => ({
        severity: monaco.MarkerSeverity.Warning,
        message: it.suggestions?.length
          ? `Ortografia (${it.word}): ${it.suggestions.slice(0, 4).join(', ')} — clique com o botão direito para corrigir`
          : `Palavra não encontrada nos dicionários ativos (${it.word})`,
        startLineNumber: it.line,
        startColumn: it.startCol,
        endLineNumber: it.line,
        endColumn: it.endCol,
      }));
      monaco.editor.setModelMarkers(model, 'tribo-spell', markers);
      errBadge.textContent = String(currentIssues.length);
      errBadge.hidden = currentIssues.length === 0;
    } catch {}
  };

  const scheduleSpellCheck = (delay = 420) => {
    clearTimeout(checkTimer);
    checkTimer = setTimeout(runSpellCheck, delay);
  };

  // Botão direito sobre uma palavra com erro abre o menu de sugestões instantâneo
  editor.onContextMenu((e) => {
    const pos = e.target?.position;
    if (!pos || !currentIssues.length) return;
    const hit = currentIssues.find(
      (it) => it.line === pos.lineNumber && pos.column >= it.startCol && pos.column <= it.endCol
    );
    if (!hit) return;
    e.event.preventDefault();
    e.event.stopPropagation();
    showSpellContextMenu(e.event.posx, e.event.posy, hit, editor, () => scheduleSpellCheck(50));
  });

  // Sincronização bidirecional com o <textarea> original
  let syncing = false;
  editor.onDidChangeModelContent(() => {
    if (syncing) return;
    syncing = true;
    ta.value = editor.getValue();
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
    syncing = false;
    scheduleSpellCheck(420);
  });

  // Sincroniza tema claro/escuro dinamicamente
  const themeObserver = new MutationObserver(() => {
    monaco.editor.setTheme(currentMonacoTheme());
  });
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  ta._triboMonaco = editor;
  scheduleSpellCheck(250);
}

function scanTextareas(root = document) {
  if (!root?.querySelectorAll) return;
  root.querySelectorAll('textarea').forEach((ta) => {
    if (!shouldUpgradeTextarea(ta) || ta._triboEditorWrap || ta._triboEditorMounting) return;
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          mountMonacoForTextarea(ta);
        }
      }, { rootMargin: '120px' });
      io.observe(ta);
    } else {
      mountMonacoForTextarea(ta);
    }
  });
}

function installGlobalTextareaUpgrader() {
  if (typeof document === 'undefined' || window.__triboTextareaInstalled) return;
  window.__triboTextareaInstalled = true;

  const start = () => {
    scanTextareas(document);
    let scheduled = false;
    const schedule = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        scanTextareas(document);
      });
    };
    const mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const n of m.addedNodes) {
          if (n.nodeType === 1 && (n.tagName === 'TEXTAREA' || n.querySelector?.('textarea'))) {
            schedule();
            return;
          }
        }
      }
    });
    mo.observe(document.body || document.documentElement, { childList: true, subtree: true });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
}

installGlobalTextareaUpgrader();
