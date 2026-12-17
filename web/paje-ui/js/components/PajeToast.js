import {globalEventBus} from '../core/EventBus.js';

export const notificationDefaults=()=>({
  position:'bottom-right',mode:'timer',seconds:5,animation:'slide',
  colors:{info:'',success:'',warning:'',error:'',background:''}
});
export const colorTokens={info:'info',success:'success',warning:'warning',error:'danger',background:'surface-elevated'};
const words=()=>({
  en:['Notification','Close','Cancel'],es:['Notificación','Cerrar','Cancelar']
}[document.documentElement.lang.slice(0,2)]||['Notificação','Fechar','Cancelar']);
const icons={
  info:'M12 11v6 M12 7v.2',success:'M7 12l3 3 7-7',
  warning:'M12 7v6 M12 17v.2',error:'M8 8l8 8 M16 8l-8 8'
};

function foreground(hex){
  const values=hex.slice(1).match(/../g).map(pair=>parseInt(pair,16)/255)
    .map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4);
  return values[0]*.2126+values[1]*.7152+values[2]*.0722>.179?'#101010':'#ffffff';
}
export function paint(card,colors={}){
  const type=card.dataset.type;
  card.style.setProperty('--notice-accent',colors[type]||'var(--paje-color-'+colorTokens[type]+')');
  card.style.setProperty('--notice-bg',colors.background||'var(--paje-color-surface-elevated)');
  card.style.setProperty('--notice-fg',colors.background?foreground(colors.background):'var(--paje-color-text)');
}

export class PajeToast extends HTMLElement {
  static show(options={}){
    globalEventBus.emit('tribo:notify',options);
  }
  draw(data,profile,finish){
    const [fallback,close,cancel]=words();
    const type=Object.hasOwn(icons,data.type)?data.type:'info';
    this.className='paje-toast';
    this.dataset.type=type;
    this.setAttribute('role',type==='error'?'alert':'status');
    this.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path/></svg><div class="notice-copy"><small></small><strong></strong><div></div></div><div class="notice-actions"></div>';
    this.querySelector('path').setAttribute('d',icons[type]);
    this.querySelector('small').textContent=data.source||'';
    this.querySelector('strong').textContent=data.title||fallback;
    this.querySelector('.notice-copy div').textContent=data.message||'';
    paint(this,profile.colors);
    const button=(text,label,result)=>{
      const el=document.createElement('button');
      el.type='button';el.textContent=text;el.setAttribute('aria-label',label);
      el.onclick=()=>finish(result);
      this.lastElementChild.append(el);
    };
    const mode=data.mode||profile.mode;
    if(data.modal)button(cancel,cancel,false);
    if(data.modal||mode==='confirm')button('OK','OK',true);
    else button('×',close,false);
    if(!data.modal&&mode==='timer'){
      const bar=document.createElement('i');
      this.append(bar);
      let remaining=data.duration||profile.seconds*1000,started,timer;
      bar.style.animationDuration=remaining+'ms';
      const pause=()=>{
        if(!timer)return;
        clearTimeout(timer);timer=null;remaining-=performance.now()-started;
        bar.style.animationPlayState='paused';
      };
      const resume=()=>{
        if(timer||this.matches(':hover,:focus-within'))return;
        started=performance.now();
        timer=setTimeout(()=>finish(false),Math.max(0,remaining));
        bar.style.animationPlayState='running';
      };
      this.onmouseenter=this.onfocusin=pause;
      this.onmouseleave=resume;
      this.addEventListener('focusin',pause);
      this.addEventListener('focusout',()=>queueMicrotask(resume));
      this.stop=()=>{clearTimeout(timer);timer=-1};
      resume();
    }
  }
  disconnectedCallback(){this.stop?.()}
}
if(!customElements.get('paje-toast'))customElements.define('paje-toast',PajeToast);
