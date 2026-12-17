import { desktopState } from '../services/DesktopState.js';
import { appById, nativeById } from '../services/AppRegistry.js';
import { windows } from '../services/WindowManager.js';
import { globalEventBus } from '../../../../paje-ui/js/core/EventBus.js';

const styles=[['glass','Vidro arredondado'],['shelf','Base em perspectiva'],['flat','Plano escuro'],['metal','Metálico clássico']];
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
    this.querySelector('[data-reset]').onclick=()=>{for(const [key,val] of Object.entries({dockCompact:true,dockStyle:'glass',dockPosition:'bottom',dockAlign:'center',dockScale:48,dockAutohide:false,dockMagnify:true,dockPinned:[...defaultPins]}))desktopState.set(key,val);};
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
