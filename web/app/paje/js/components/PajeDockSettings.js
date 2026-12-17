import { desktopState } from '../services/DesktopState.js';
import { appById, nativeById } from '../services/AppRegistry.js';
import { windows } from '../services/WindowManager.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';

const styles=[['glass','Vidro arredondado'],['shelf','Base em perspectiva'],['flat','Plano escuro'],['metal','Metálico clássico'],['custom','Personalizado (3D / Degradê)']];
const positions=[['bottom','Inferior'],['top','Superior'],['left','Esquerda'],['right','Direita']];
const aligns=[['start','Início'],['center','Centro'],['end','Final']];
const defaultPins=['web-saci','terminal','externo-firefox','web-discos','loja'];
const names={'web-saci':'Saci',terminal:'Terminal','externo-firefox':'Firefox','web-discos':'Discos',loja:'Loja'};
const icons={'web-saci':'files.svg',terminal:'terminal.svg','externo-firefox':'firefox.png','web-discos':'discos.svg',loja:'store.svg'};

class PajeDockSettings extends HTMLElement {
  connectedCallback(){
    if(this.firstElementChild){this.sync();this.drawPins();return;}
    this.innerHTML=`<section class="dock-settings-card" aria-label="Personalizar Dock">
      <header><div><strong>Personalizar Dock</strong><small>Prévia em tempo real</small></div><button type="button" data-close aria-label="Fechar">×</button></header>
      <div class="dock-settings-body">
        <fieldset><legend>Formato</legend><div class="dock-settings-format"><button type="button" data-format="true">Compacto</button><button type="button" data-format="false">Painel expandido</button></div></fieldset>
        <fieldset data-styles><legend>Estilo</legend><div class="dock-style-grid">${styles.map(([id,label])=>`<button type="button" data-style="${id}"><span class="dock-style-preview style-${id}"><i></i><i></i><i></i><i></i></span><small>${label}</small></button>`).join('')}</div></fieldset>
        <fieldset data-custom-dock-box><legend>Personalização Visual do Dock (Tempo Real)</legend>
          <div style="display:grid;gap:10px;">
            <label style="display:grid;gap:4px;font-size:12px;"><span>Tipo de Degradê</span>
              <select class="paje-input" data-dc="gradType">
                <option value="linear">Linear (Horizontal / Vertical / Angular)</option>
                <option value="radial">Radial / Circular</option>
                <option value="conic">Cônico / Radiano (360°)</option>
              </select>
            </label>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
              <label style="display:grid;gap:4px;font-size:12px;"><span>Cor 1</span><input type="color" data-dc="c1" style="width:100%;height:32px;"></label>
              <label style="display:grid;gap:4px;font-size:12px;"><span>Cor 2</span><input type="color" data-dc="c2" style="width:100%;height:32px;"></label>
              <label style="display:grid;gap:4px;font-size:12px;"><span><input type="checkbox" data-dc-c3on style="width:13px;height:13px;margin-right:4px;vertical-align:middle;">Cor 3</span><input type="color" data-dc="c3" style="width:100%;height:32px;"></label>
            </div>
            <label class="dock-settings-slider"><span>Ângulo / Rotação <output data-dc-val="angle"></output></span><input type="range" min="0" max="360" step="5" data-dc="angle"></label>
            <label class="dock-settings-slider"><span>Perspectiva 3D (Trapézio) <output data-dc-val="tilt"></output></span><input type="range" min="0" max="55" step="1" data-dc="tilt"></label>
            <label class="dock-settings-slider"><span>Opacidade <output data-dc-val="opacity"></output></span><input type="range" min="15" max="100" step="1" data-dc="opacity"></label>
            <label class="dock-settings-slider"><span>Blur (Vidro) <output data-dc-val="blur"></output></span><input type="range" min="0" max="32" step="1" data-dc="blur"></label>
            <label class="dock-settings-slider"><span>Raio das Bordas <output data-dc-val="radius"></output></span><input type="range" min="0" max="28" step="1" data-dc="radius"></label>
            <div style="display:flex;gap:8px;align-items:center;">
              <label class="paje-btn" style="flex:1;cursor:pointer;text-align:center;font-size:12px;">Imagem de Fundo (Workspace)<input type="file" accept="image/*" data-dc-bg hidden></label>
              <button type="button" class="paje-btn" data-dc-bg-clear style="font-size:12px;">Limpar</button>
            </div>
            <div style="display:flex;gap:8px;align-items:center;padding-top:6px;border-top:1px solid var(--paje-color-border,rgba(255,255,255,.1));">
              <input type="text" class="paje-input" data-dc-preset-name placeholder="Nome do novo estilo de Dock…" style="flex:1;min-height:34px;font-size:12.5px;">
              <button type="button" class="paje-btn paje-btn-primary" data-dc-save-preset style="min-height:34px;font-size:12px;">+ Salvar novo Dock</button>
            </div>
            <div data-dc-presets style="display:flex;flex-wrap:wrap;gap:6px;"></div>
          </div>
        </fieldset>
        <fieldset><legend>Posição</legend><div class="dock-settings-segment">${positions.map(([id,label])=>`<button type="button" data-position="${id}">${label}</button>`).join('')}</div></fieldset>
        <fieldset data-align-group><legend>Alinhamento</legend><div class="dock-settings-segment">${aligns.map(([id,label])=>`<button type="button" data-align="${id}">${label}</button>`).join('')}</div></fieldset>
        <fieldset><legend>Tamanho e comportamento</legend><label class="dock-settings-slider"><span>Escala dos ícones <output data-scale-value></output></span><input type="range" min="32" max="72" step="4" data-scale></label>
        <label class="dock-settings-toggle">Ocultar automaticamente<input type="checkbox" role="switch" data-toggle="dockAutohide"></label><label class="dock-settings-toggle">Ampliar ao passar o mouse<input type="checkbox" role="switch" data-toggle="dockMagnify"></label></fieldset>
        <fieldset><legend>Aplicativos fixados</legend><div data-pins></div><small class="dock-settings-note">Altere a ordem dos atalhos ou remova os que não usa.</small></fieldset>
      </div><footer><button type="button" data-reset>Restaurar padrão</button><button type="button" data-close>Concluído</button></footer></section>`;
    this.querySelector('header').remove();
    this.querySelector('footer [data-close]').remove();
    for(const [attr,key,convert] of [['format','dockCompact',v=>v==='true'],['style','dockStyle',v=>v],['position','dockPosition',v=>v],['align','dockAlign',v=>v]]){
      for(const el of this.querySelectorAll('[data-'+attr+']'))el.onclick=()=>desktopState.set(key,convert(el.dataset[attr]));
      desktopState.subscribe(key,()=>this.sync());
    }
    const scale=this.querySelector('[data-scale]');scale.oninput=()=>desktopState.set('dockScale',Number(scale.value));
    desktopState.subscribe('dockScale',()=>this.sync());
    for(const el of this.querySelectorAll('[data-toggle]')){el.onchange=()=>desktopState.set(el.dataset.toggle,el.checked);desktopState.subscribe(el.dataset.toggle,()=>this.sync());}
    desktopState.subscribe('dockPinned',()=>this.drawPins());
    globalEventBus.on('paje:nativos',()=>this.drawPins());
    window.addEventListener('paje:locale-change',()=>this.drawPins());
    const updateCustom = (patch) => {
      const cur = { gradType: 'linear', c1: '#1e2433', c2: '#2a3347', c3: '', angle: 135, opacity: 0.78, blur: 18, radius: 18, tilt: 0, bgImage: '', ...(desktopState.get('dockCustom') || {}) };
      desktopState.set('dockStyle', 'custom');
      desktopState.set('dockCustom', { ...cur, ...patch });
    };
    for (const el of this.querySelectorAll('[data-dc]')) {
      const k = el.dataset.dc;
      const ev = el.tagName === 'SELECT' ? 'onchange' : 'oninput';
      el[ev] = () => {
        if (k === 'opacity') updateCustom({ opacity: Number(el.value) / 100 });
        else if (['angle', 'blur', 'radius', 'tilt'].includes(k)) updateCustom({ [k]: Number(el.value) });
        else if (k === 'c3') { const cb = this.querySelector('[data-dc-c3on]'); if (cb) cb.checked = true; updateCustom({ c3: el.value }); }
        else updateCustom({ [k]: el.value });
      };
    }
    const c3on = this.querySelector('[data-dc-c3on]');
    if (c3on) c3on.onchange = () => updateCustom({ c3: c3on.checked ? (this.querySelector('[data-dc="c3"]')?.value || '#3b82f6') : '' });
    const bgFile = this.querySelector('[data-dc-bg]');
    if (bgFile) bgFile.onchange = () => {
      const f = bgFile.files?.[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => updateCustom({ bgImage: String(r.result || '') });
      r.readAsDataURL(f);
    };
    const bgClr = this.querySelector('[data-dc-bg-clear]');
    if (bgClr) bgClr.onclick = () => updateCustom({ bgImage: '' });
    const savePresetBtn = this.querySelector('[data-dc-save-preset]');
    const presetNameInput = this.querySelector('[data-dc-preset-name]');
    const renderPresets = () => {
      const box = this.querySelector('[data-dc-presets]');
      if (!box) return;
      const list = Array.isArray(desktopState.get('dockPresets')) ? desktopState.get('dockPresets') : [];
      box.innerHTML = '';
      for (const [idx, pr] of list.entries()) {
        const chip = document.createElement('div');
        chip.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border-radius:999px;border:1px solid var(--paje-color-border,rgba(255,255,255,.16));background:var(--paje-color-surface-alt,#181d29);font-size:12px;';
        chip.innerHTML = `<button type="button" data-use style="border:0;background:transparent;color:inherit;cursor:pointer;padding:0;font-weight:600;"></button><button type="button" data-del title="Remover" style="border:0;background:transparent;color:#f87171;cursor:pointer;padding:0 2px;font-size:13px;">×</button>`;
        chip.querySelector('[data-use]').textContent = pr.name;
        chip.querySelector('[data-use]').onclick = () => {
          desktopState.set('dockStyle', 'custom');
          desktopState.set('dockCustom', { ...pr.config });
        };
        chip.querySelector('[data-del]').onclick = () => {
          const next = list.filter((_, i) => i !== idx);
          desktopState.set('dockPresets', next);
        };
        box.appendChild(chip);
      }
    };
    if (savePresetBtn) {
      savePresetBtn.onclick = () => {
        const name = (presetNameInput?.value || '').trim() || `Meu Dock ${(desktopState.get('dockPresets')?.length || 0) + 1}`;
        const cur = { ...(desktopState.get('dockCustom') || {}) };
        const list = Array.isArray(desktopState.get('dockPresets')) ? [...desktopState.get('dockPresets')] : [];
        list.push({ name, config: cur });
        desktopState.set('dockPresets', list);
        if (presetNameInput) presetNameInput.value = '';
        renderPresets();
      };
    }
    desktopState.subscribe('dockPresets', renderPresets);
    desktopState.subscribe('dockCustom', () => this.sync());
    renderPresets();

    this.querySelector('[data-reset]').onclick=()=>{for(const [key,val] of Object.entries({dockCompact:true,dockStyle:'glass',dockCustom:{gradType:'linear',c1:'#1e2433',c2:'#2a3347',c3:'',angle:135,opacity:0.78,blur:18,radius:18,tilt:0,bgImage:''},dockPosition:'bottom',dockAlign:'center',dockScale:48,dockAutohide:false,dockMagnify:true,dockPinned:[...defaultPins]}))desktopState.set(key,val);};
    this.sync();this.drawPins();
  }
  sync(){
    const compact=desktopState.get('dockCompact');
    for(const [attr,key] of [['format','dockCompact'],['style','dockStyle'],['position','dockPosition'],['align','dockAlign']]){
      for(const el of this.querySelectorAll('[data-'+attr+']')){el.setAttribute('aria-pressed',String(String(desktopState.get(key))===el.dataset[attr]));el.disabled=!compact&&['style','align'].includes(attr);}
    }
    this.querySelector('[data-styles]').hidden=!compact;this.querySelector('[data-align-group]').hidden=!compact;
    const size=desktopState.get('dockScale');this.querySelector('[data-scale]').value=size;this.querySelector('[data-scale-value]').textContent=size+' px';
    for(const el of this.querySelectorAll('[data-toggle]'))el.checked=desktopState.get(el.dataset.toggle);
    const dc = { gradType: 'linear', c1: '#1e2433', c2: '#2a3347', c3: '', angle: 135, opacity: 0.78, blur: 18, radius: 18, tilt: 0, bgImage: '', ...(desktopState.get('dockCustom') || {}) };
    const setDc = (k, v) => { const e = this.querySelector(`[data-dc="${k}"]`); if (e) e.value = v; };
    const setVal = (k, v) => { const e = this.querySelector(`[data-dc-val="${k}"]`); if (e) e.textContent = v; };
    setDc('gradType', dc.gradType); setDc('c1', dc.c1); setDc('c2', dc.c2);
    if (dc.c3) setDc('c3', dc.c3);
    const cb3 = this.querySelector('[data-dc-c3on]'); if (cb3) cb3.checked = !!dc.c3;
    setDc('angle', dc.angle); setVal('angle', `${dc.angle}°`);
    setDc('tilt', dc.tilt); setVal('tilt', `${dc.tilt}°`);
    setDc('opacity', Math.round(dc.opacity * 100)); setVal('opacity', `${Math.round(dc.opacity * 100)}%`);
    setDc('blur', dc.blur); setVal('blur', `${dc.blur}px`);
    setDc('radius', dc.radius); setVal('radius', `${dc.radius}px`);
  }
  drawPins(){
    const host=this.querySelector('[data-pins]');if(!host)return;
    const pins=[...desktopState.get('dockPinned')];host.replaceChildren();
    const btn=(text,title,fn,disabled=false)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.title=title;b.setAttribute('aria-label',title);b.onclick=fn;b.disabled=disabled;return b;};
    for(const [i,id] of pins.entries()){
      const app=appById(id)||nativeById(id);const row=document.createElement('div');row.className='dock-settings-pin';
      const icon=app?.logo||(icons[id]&&'/app/paje/icons/system/apps/'+icons[id]);if(icon){const img=document.createElement('img');img.src=icon;img.alt='';row.append(img);}
      const label=document.createElement('span');label.textContent=app?.name||names[id]||id;row.append(label);
      const move=delta=>{const next=[...pins];[next[i],next[i+delta]]=[next[i+delta],next[i]];desktopState.set('dockPinned',next);};
      row.append(btn('↑','Mover para cima',()=>move(-1),i===0),btn('↓','Mover para baixo',()=>move(1),i===pins.length-1),btn('×','Desafixar',()=>desktopState.set('dockPinned',pins.filter(p=>p!==id))));host.append(row);
    }
    const available=defaultPins.filter(id=>!pins.includes(id));
    for(const id of available){host.append(btn('+ '+names[id],'Fixar '+names[id],()=>desktopState.set('dockPinned',[...pins,id])));}
  }
}
customElements.define('paje-dock-settings',PajeDockSettings);
