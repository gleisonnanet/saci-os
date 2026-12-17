/* Tribo OS Studio — Frontend */
(function () {
  const toastEl = document.getElementById('st-toast');
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.className = 'st-toast show';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { toastEl.className = 'st-toast'; }, 3500);
  }

  // Navegação por abas
  document.querySelectorAll('.st-nav-btn').forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.tab;
      document.querySelectorAll('.st-nav-btn').forEach(b => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.st-tab').forEach(t => t.classList.toggle('active', t.id === `tab-${id}`));
      if (id === 'design') loadElementsCss();
      if (id === 'preview' && !document.getElementById('live-frame').src) loadPreviewTarget();
      if (id === 'packages') loadPackages();
      if (id === 'services') loadServices();
      if (id === 'iso') { loadIsoInfo(); loadUsbDevices(); }
    };
  });

  // ---- 1. Identidade, Menu de Boot Multilíngue, Resoluções & Mídia Validada ----
  const MENU_LABELS = {
    title: 'Título do Menu',
    start_live: 'Opção: Iniciar Live / Desktop',
    install: 'Opção: Instalar no Disco',
    safe_video: 'Opção: Vídeo Básico (UEFI SCFB)',
    recovery: 'Opção: Terminal de Recuperação',
    reboot: 'Opção: Reiniciar',
    shutdown: 'Opção: Desligar',
  };
  let bootMenuState = {};
  let bootResState = [];
  const selBootLang = document.getElementById('sel-boot-lang');

  function renderBootMenuFields() {
    const box = document.getElementById('boot-menu-fields');
    if (!box || !selBootLang) return;
    const lang = selBootLang.value || 'pt-BR';
    const current = bootMenuState[lang] || {};
    box.innerHTML = '';
    for (const [key, lbl] of Object.entries(MENU_LABELS)) {
      const wrap = document.createElement('label');
      wrap.style.cssText = 'display:grid;gap:4px;font-size:12px;color:#cbd5e1;';
      wrap.innerHTML = `<span>${lbl}</span><input type="text" class="st-input" data-menu-key="${key}">`;
      const inp = wrap.querySelector('input');
      inp.value = current[key] || '';
      inp.oninput = () => {
        bootMenuState[lang] = bootMenuState[lang] || {};
        bootMenuState[lang][key] = inp.value;
      };
      box.append(wrap);
    }
  }

  function renderBootResolutions() {
    const box = document.getElementById('boot-res-list');
    if (!box) return;
    box.innerHTML = '';
    for (const res of bootResState) {
      const chip = document.createElement('span');
      chip.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:#1e293b;border:1px solid #334155;font-size:12px;font-family:monospace;';
      chip.innerHTML = `${res.replace('x', ' × ')} <button type="button" style="background:transparent;border:0;color:#f87171;cursor:pointer;padding:0;min-height:0;font-size:13px;" title="Remover">×</button>`;
      chip.querySelector('button').onclick = () => {
        bootResState = bootResState.filter(x => x !== res);
        renderBootResolutions();
      };
      box.append(chip);
    }
  }

  if (selBootLang) selBootLang.onchange = renderBootMenuFields;
  const btnAddRes = document.getElementById('btn-add-res');
  if (btnAddRes) {
    btnAddRes.onclick = () => {
      const inp = document.getElementById('inp-add-res');
      const v = (inp.value || '').trim().toLowerCase().replace(/\s+/g, '');
      if (!/^\d{3,4}x\d{3,4}$/.test(v)) { toast('Formato inválido. Use LARGURAxALTURA (ex: 3440x1440).'); return; }
      if (!bootResState.includes(v)) bootResState.unshift(v);
      inp.value = '';
      renderBootResolutions();
    };
  }

  async function loadIdentity() {
    const res = await fetch('/api/studio/identity');
    const data = await res.json();
    document.getElementById('inp-os-name').value = data.config.os_name || 'Tribo OS';
    document.getElementById('inp-os-tagline').value = data.config.os_tagline || '';
    bootMenuState = data.config.boot_menu || {};
    bootResState = Array.from(data.config.boot_resolutions || []);
    if (selBootLang) selBootLang.value = data.config.boot_menu_lang || 'pt-BR';
    renderBootMenuFields();
    renderBootResolutions();

    // Vídeo de Boot — especificação + metadados reais
    if (data.video) {
      const sp = data.video.spec || {};
      const specEl = document.getElementById('boot-video-spec');
      const actEl = document.getElementById('boot-video-actual');
      if (specEl) specEl.textContent = `Especificação obrigatória: ${sp.recommended || 'MP4 1280×720 até 1920×1080'}`;
      if (actEl) {
        const mb = (data.video.size / (1024 * 1024)).toFixed(2);
        const dim = data.video.width ? `${data.video.width}×${data.video.height}` : 'resolução não detectada';
        actEl.textContent = data.video.exists
          ? `Arquivo atual: ${dim} · codec ${data.video.codec || 'mp4'} · ${data.video.duration || '?'}s · ${mb} MiB`
          : 'Nenhum vídeo boot-loop.mp4 encontrado.';
      }
    }

    const grid = document.getElementById('boot-grid');
    grid.innerHTML = '';
    for (const im of data.images) {
      const card = document.createElement('div');
      card.className = 'boot-card';
      const kb = (im.size / 1024).toFixed(1);
      const sp = im.spec || {};
      const actualDim = im.width ? `${im.width}×${im.height}` : 'ausente';
      card.innerHTML = `<img src="/api/studio/boot-image/${im.name}?t=${im.mtime}" alt="${im.name}">`
        + `<div class="boot-meta"><strong>${im.name}</strong><span>${actualDim} · ${kb} KB</span></div>`
        + `<small style="display:block;font-size:11px;color:#38bdf8;margin-bottom:6px;">${sp.label || ''}: ${sp.recommended || ''}<br><span style="color:#94a3b8;">Aceito: ${sp.min_w}×${sp.min_h} até ${sp.max_w}×${sp.max_h}</span></small>`
        + `<label class="st-btn" style="text-align:center;">Substituir PNG<input type="file" accept="image/png" hidden></label>`;
      card.querySelector('input').onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const fd = new FormData();
        fd.append('file', file);
        const r = await fetch(`/api/studio/boot-image/${im.name}`, { method: 'POST', body: fd });
        if (r.ok) { toast(`Imagem ${im.name} validada e atualizada!`); loadIdentity(); }
        else {
          const err = await r.json().catch(() => ({}));
          toast(err.detail || 'Erro ao enviar imagem (verifique formato PNG e resolução).');
        }
      };
      grid.appendChild(card);
    }
  }

  document.getElementById('btn-save-id').onclick = async () => {
    const r = await fetch('/api/studio/identity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        os_name: document.getElementById('inp-os-name').value,
        os_tagline: document.getElementById('inp-os-tagline').value,
        boot_menu_lang: selBootLang ? selBootLang.value : 'pt-BR',
        boot_menu: bootMenuState,
        boot_resolutions: bootResState,
      })
    });
    if (r.ok) toast('Identidade, textos do menu de boot e resoluções salvos!');
    else {
      const err = await r.json().catch(() => ({}));
      toast(err.detail || 'Erro ao salvar identidade.');
    }
  };

  // ---- 2. Live Preview & Editor ----
  const selTarget = document.getElementById('sel-preview-target');
  const selFile = document.getElementById('sel-preview-file');
  const codeEditor = document.getElementById('code-editor');
  const lblFile = document.getElementById('lbl-editing-file');
  const liveFrame = document.getElementById('live-frame');

  async function loadPreviewTarget() {
    const target = selTarget.value;
    liveFrame.src = `/preview/${target}/index.html?t=${Date.now()}`;
    const res = await fetch(`/api/studio/preview-files/${target}`);
    const data = await res.json();
    const sorted = (data.files || []).slice().sort((a, b) => {
      const rank = f => f.startsWith('modulos/') && f.includes('-panel') ? 0
        : f.startsWith('modulos/') ? 1
        : f.endsWith('.css') ? 2
        : f === 'index.html' ? 3 : 4;
      return rank(a) - rank(b) || a.localeCompare(b);
    });
    selFile.innerHTML = sorted.map(f => `<option value="${f}">${f}</option>`).join('');
    if (sorted.length) loadCodeFile(sorted[0]);
  }

  async function loadCodeFile(path) {
    const target = selTarget.value;
    const res = await fetch(`/api/studio/file/${target}?` + new URLSearchParams({ path }));
    const data = await res.json();
    lblFile.textContent = `${target}/${path}`;
    codeEditor.value = data.content || '';
  }

  selTarget.onchange = loadPreviewTarget;
  selFile.onchange = () => loadCodeFile(selFile.value);
  document.getElementById('btn-reload-preview').onclick = () => {
    liveFrame.src = `/preview/${selTarget.value}/index.html?t=${Date.now()}`;
  };
  document.getElementById('btn-save-code').onclick = async () => {
    const target = selTarget.value;
    const path = selFile.value;
    const r = await fetch(`/api/studio/file/${target}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, content: codeEditor.value })
    });
    if (r.ok) {
      toast(`Salvo ${path}! Recarregando preview...`);
      liveFrame.src = `/preview/${target}/index.html?t=${Date.now()}`;
    }
  };

  // ---- 3. Pacotes FreeBSD ----
  let pkgRoots = [];
  async function loadPackages() {
    const res = await fetch('/api/studio/packages');
    const data = await res.json();
    pkgRoots = data.roots || [];
    document.getElementById('pkg-summary').textContent = `${pkgRoots.length} pacotes raiz · ${data.total_resolved} resolvidos (${data.total_mb} MiB)`;
    renderPkgChips();
  }

  function renderPkgChips() {
    const box = document.getElementById('pkg-chips');
    box.innerHTML = '';
    for (const name of pkgRoots) {
      const chip = document.createElement('span');
      chip.className = 'st-chip';
      chip.innerHTML = `<span>${name}</span><button type="button" title="Remover">×</button>`;
      chip.querySelector('button').onclick = async () => {
        pkgRoots = pkgRoots.filter(x => x !== name);
        await savePackages();
      };
      box.appendChild(chip);
    }
  }

  async function savePackages() {
    const r = await fetch('/api/studio/packages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roots: pkgRoots })
    });
    if (r.ok) { toast('Lista de pacotes atualizada.'); loadPackages(); }
  }

  document.getElementById('btn-add-pkg').onclick = async () => {
    const inp = document.getElementById('inp-new-pkg');
    const val = inp.value.trim();
    if (!val) return;
    if (!pkgRoots.includes(val)) pkgRoots.push(val);
    inp.value = '';
    await savePackages();
  };

  document.getElementById('btn-sync-pkgs').onclick = async () => {
    const logEl = document.getElementById('pkg-log');
    logEl.style.display = 'block';
    logEl.textContent = 'Sincronizando pacotes FreeBSD...\n';
    const r = await fetch('/api/studio/packages/sync', { method: 'POST' });
    const { job_id } = await r.json();
    pollJob(job_id, logEl, () => loadPackages());
  };

  // ---- 4. Serviços rc.d ----
  let servicesCache = [];
  let selectedSvc = null;
  async function loadServices() {
    const res = await fetch('/api/studio/services');
    const data = await res.json();
    servicesCache = data.services || [];
    const list = document.getElementById('svc-list');
    list.innerHTML = '';
    for (const s of servicesCache) {
      const row = document.createElement('div');
      row.className = 'st-svc-item' + (selectedSvc === s.name ? ' active' : '');
      row.innerHTML = `<span>${s.name}</span><span class="st-pill ${s.enabled_in_boot ? '' : 'off'}">${s.enabled_in_boot ? 'Auto' : 'Manual'}</span>`;
      row.onclick = () => selectService(s);
      list.appendChild(row);
    }
    if (!selectedSvc && servicesCache.length) selectService(servicesCache[0]);
  }

  function selectService(s) {
    selectedSvc = s.name;
    document.getElementById('lbl-svc-name').textContent = s.name;
    document.getElementById('chk-svc-auto').checked = !!s.enabled_in_boot;
    document.getElementById('svc-editor').value = s.content || '';
    document.querySelectorAll('.st-svc-item').forEach(el => {
      el.classList.toggle('active', el.firstChild.textContent === s.name);
    });
  }

  document.getElementById('btn-new-svc').onclick = () => {
    const name = document.getElementById('inp-new-svc').value.trim();
    if (!name.startsWith('tribo_')) { toast('Use prefixo tribo_ (ex: tribo_obs).'); return; }
    const tmpl = `#!/bin/sh\n# PROVIDE: ${name}\n# REQUIRE: NETWORKING\n. /etc/rc.subr\n\nname="${name}"\nrcvar=${name}_enable\ncommand="/usr/sbin/daemon"\ncommand_args="-f -p /var/run/${name}.pid /usr/local/bin/SEU_COMANDO"\n\nload_rc_config $name\n: \${${name}_enable:="NO"}\nrun_rc_command "$1"\n`;
    selectService({ name, enabled_in_boot: true, content: tmpl });
    toast(`Modelo criado para ${name}. Edite e clique em Salvar Serviço.`);
  };

  document.getElementById('btn-save-svc').onclick = async () => {
    if (!selectedSvc) return;
    const r = await fetch('/api/studio/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: selectedSvc,
        content: document.getElementById('svc-editor').value,
        autostart: document.getElementById('chk-svc-auto').checked
      })
    });
    if (r.ok) { toast(`Serviço ${selectedSvc} salvo!`); loadServices(); }
  };

  // ---- 5. ISO & Pendrive USB ----
  async function loadIsoInfo() {
    const res = await fetch('/api/studio/iso/info');
    const d = await res.json();
    const box = document.getElementById('iso-meta');
    if (!d.exists) { box.textContent = 'Nenhuma ISO gerada ainda.'; return; }
    box.innerHTML = `Arquivo: <code>${d.path}</code><br>Tamanho: <strong>${d.size_gb} GiB</strong><br>SHA-256: <code>${d.sha256}</code>`;
  }

  async function loadUsbDevices() {
    const res = await fetch('/api/studio/usb/devices');
    const d = await res.json();
    const sel = document.getElementById('sel-usb');
    if (!d.devices.length) {
      sel.innerHTML = '<option value="">Nenhum pendrive USB detectado</option>';
      return;
    }
    sel.innerHTML = d.devices.map(u => `<option value="${u.device}">${u.device} · ${u.label} (${u.size} · ${u.fstype})</option>`).join('');
  }

  function pollJob(jobId, logEl, onDone) {
    const timer = setInterval(async () => {
      const r = await fetch(`/api/studio/jobs/${jobId}`);
      const d = await r.json();
      logEl.textContent = d.log || '';
      logEl.scrollTop = logEl.scrollHeight;
      if (d.status !== 'running') {
        clearInterval(timer);
        toast(d.status === 'done' ? 'Tarefa concluída com sucesso!' : 'Tarefa terminou com erro.');
        if (onDone) onDone();
      }
    }, 1500);
  }

  document.getElementById('btn-refresh-usb').onclick = loadUsbDevices;
  document.getElementById('btn-build-iso').onclick = async () => {
    const logEl = document.getElementById('iso-log');
    logEl.textContent = 'Iniciando build da ISO...\n';
    const r = await fetch('/api/studio/iso/build', { method: 'POST' });
    const { job_id } = await r.json();
    pollJob(job_id, logEl, loadIsoInfo);
  };
  document.getElementById('btn-copy-usb').onclick = async () => {
    const dev = document.getElementById('sel-usb').value;
    if (!dev) { toast('Plugue um pendrive USB e clique em Detectar USB.'); return; }
    const logEl = document.getElementById('iso-log');
    logEl.textContent = `Copiando ISO para ${dev}...\n`;
    const r = await fetch('/api/studio/usb/copy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device: dev, filename: 'Tribo-OS.iso' })
    });
    const { job_id } = await r.json();
    pollJob(job_id, logEl, loadUsbDevices);
  };

  // ---- 1B. Design Tokens Unificados (tokens.css) ----
  async function loadTokens() {
    const res = await fetch('/api/studio/tokens');
    const data = await res.json();
    const grid = document.getElementById('tokens-grid');
    if (!grid) return;
    grid.innerHTML = '';
    for (const tk of data.tokens || []) {
      const box = document.createElement('div');
      box.style.cssText = 'display:flex;align-items:center;gap:8px;background:#0b0e15;border:1px solid #29334a;border-radius:8px;padding:7px 9px;';
      box.innerHTML = `<input type="color" data-var="${tk.var}" value="${tk.value}" style="width:30px;height:30px;border:0;background:transparent;cursor:pointer;">`
        + `<div style="min-width:0;"><div style="font-size:12px;font-weight:600;color:#e2e8f0;">${tk.label}</div><div style="font-size:10.5px;color:#64748b;overflow:hidden;text-overflow:ellipsis;">${tk.var}</div></div>`;
      grid.appendChild(box);
    }
  }

  document.getElementById('btn-save-tokens').onclick = async () => {
    const payload = {};
    document.querySelectorAll('#tokens-grid input[type="color"]').forEach(inp => {
      payload[inp.dataset.var] = inp.value;
    });
    const r = await fetch('/api/studio/tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tokens: payload })
    });
    if (r.ok) {
      toast('Tokens globais salvos! Configurações, Loja e Instalador atualizados.');
      if (liveFrame.src) liveFrame.src = `/preview/${selTarget.value}/index.html?t=${Date.now()}`;
    }
  };

  // Upload do vídeo de boot (boot-loop.mp4)
  const inpBootVideo = document.getElementById('inp-boot-video');
  if (inpBootVideo) {
    inpBootVideo.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const fd = new FormData();
      fd.append('file', file);
      toast('Enviando vídeo de boot...');
      const r = await fetch('/api/studio/boot-video', { method: 'POST', body: fd });
      if (r.ok) {
        toast('Vídeo de boot validado e atualizado!');
        document.getElementById('boot-video-preview').src = `/api/studio/boot-video?t=${Date.now()}`;
        loadIdentity();
      } else {
        const err = await r.json().catch(() => ({}));
        toast(err.detail || 'Erro ao enviar vídeo MP4.');
      }
    };
  }

  // ---- 2B. Design System (Datasheet + elements.css + Breakpoints) ----
  const elCssEditor = document.getElementById('elements-css-editor');
  const dsFrame = document.getElementById('datasheet-frame');
  async function loadElementsCss() {
    if (!elCssEditor) return;
    const res = await fetch('/api/studio/elements-css');
    const data = await res.json();
    elCssEditor.value = data.content || '';
  }
  const btnSaveElCss = document.getElementById('btn-save-elements-css');
  if (btnSaveElCss) {
    btnSaveElCss.onclick = async () => {
      const r = await fetch('/api/studio/elements-css', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: elCssEditor.value })
      });
      if (r.ok) {
        toast('elements.css salvo! Datasheet e previews atualizados.');
        if (dsFrame) dsFrame.src = `/datasheet?t=${Date.now()}`;
        if (liveFrame.src) liveFrame.src = `/preview/${selTarget.value}/index.html?t=${Date.now()}`;
      }
    };
  }
  document.querySelectorAll('.vp-btn').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('.vp-btn').forEach(b => b.classList.toggle('primary', b === btn));
      if (dsFrame) dsFrame.style.width = btn.dataset.vp;
    };
  });

  loadIdentity();
  loadTokens();
})();
