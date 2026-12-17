'use strict';
const locale=new URLSearchParams(location.search).get('lang')||'pt';
const messages={
 pt:['SESSÃO LOCAL','Seu espaço. Suas escolhas.','Entre e continue de onde a sua criatividade parou.','Senha','Entrar','● Sessão local · offline','Teclado','Energia','Escolha sua conta','Confira a conta e a senha.','Contas indisponíveis.','Aguarde antes de tentar novamente.','Mostrar senha','Ocultar senha','Desligar','Reiniciar','Caps Lock ativado','Caps Lock desativado'],
 en:['LOCAL SESSION','Your space. Your choices.','Sign in and pick up where your creativity left off.','Password','Sign in','● Local session · offline','Keyboard','Power','Choose your account','Check the account and password.','Accounts unavailable.','Please wait before trying again.','Show password','Hide password','Shut down','Restart','Caps Lock on','Caps Lock off'],
 es:['SESIÓN LOCAL','Tu espacio. Tus decisiones.','Entra y continúa donde dejaste tu creatividad.','Contraseña','Entrar','● Sesión local · sin conexión','Teclado','Energía','Elige tu cuenta','Comprueba la cuenta y la contraseña.','Cuentas no disponibles.','Espera antes de volver a intentarlo.','Mostrar contraseña','Ocultar contraseña','Apagar','Reiniciar','Bloq Mayús activado','Bloq Mayús desactivado']
};
const text=messages[locale]||messages.pt,$=s=>document.querySelector(s),password=$('#login-password'),form=$('#login-form'),submit=form.querySelector('[type=submit]'),status=$('#login-feedback');
document.documentElement.lang=locale;
['session','welcome','welcomeDesc','password','enter','local','keyboard','power'].forEach((k,i)=>document.querySelectorAll('[data-t="'+k+'"]').forEach(e=>e.textContent=text[i]));
$('#accounts').setAttribute('aria-label',text[8]);
const challenge=location.hash.slice(1)||sessionStorage.getItem('tribo-greeter')||'';
sessionStorage.setItem('tribo-greeter',challenge);history.replaceState(null,'',location.pathname+location.search);
function tick(){ $('.auth-time').textContent=new Intl.DateTimeFormat(locale,{hour:'2-digit',minute:'2-digit'}).format(Date.now()) }
tick();setInterval(tick,10000);
const reveal=$('.reveal');reveal.setAttribute('aria-label',text[12]);reveal.onclick=()=>{const show=password.type==='password';password.type=show?'text':'password';reveal.setAttribute('aria-label',text[show?13:12]);password.focus()};
let selected='',caps=false;
document.addEventListener('keydown',e=>{caps=e.getModifierState('CapsLock')});
const pop=$('#footer-actions');
$('[data-action=keyboard]').onclick=()=>{pop.hidden=false;pop.textContent=text[caps?16:17]};
$('[data-action=power]').onclick=()=>{
  pop.replaceChildren();pop.hidden=false;
  ['shutdown','restart'].forEach((action,i)=>{const b=document.createElement('button');b.className='paje-btn paje-btn-secondary';b.textContent=text[14+i];b.onclick=async()=>{
    b.disabled=true;try{const r=await fetch('/api/saci/power',{method:'POST',headers:{'Content-Type':'application/json','x-paje-power':action,'x-tribo-greeter':challenge},body:JSON.stringify({action})});if(!r.ok)throw Error()}catch{status.textContent=text[10];b.disabled=false}
  };pop.append(b)});
};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.auth-footer'))pop.hidden=true});
function buildPicker(users){
  const track=$('#accounts'),view=$('.people-viewport'),previous=$('#previous'),next=$('#next');
  const directions=({en:['Previous account','Next account'],es:['Cuenta anterior','Cuenta siguiente'],pt:['Conta anterior','Próxima conta']})[locale]||['Conta anterior','Próxima conta'];
  previous.setAttribute('aria-label',directions[0]);next.setAttribute('aria-label',directions[1]);
  const tones=['primary','info','success','warning'];
  let index=0,gesture=null,skipClick=false;
  const items=users.map((a,i)=>{
    const button=document.createElement('button'),portrait=document.createElement('span'),monogram=document.createElement('span');
    const full=a.name||a.user;
    button.type='button';button.className='person';button.setAttribute('role','radio');button.setAttribute('aria-label',full+' (@'+a.user+')');button.title=full+' · @'+a.user;
    portrait.className='portrait';portrait.setAttribute('aria-hidden','true');portrait.style.setProperty('--tone','var(--paje-color-'+tones[i%tones.length]+')');
    portrait.innerHTML='<svg viewBox="0 0 48 48" fill="currentColor" aria-hidden="true"><circle cx="24" cy="16" r="8"/><path d="M7 40c1-9 8-14 17-14s16 5 17 14c-9 5-25 5-34 0Z"/></svg>';
    monogram.className='monogram';monogram.textContent=full.trim().split(/\s+/).filter((_,i,all)=>!i||i===all.length-1).map(w=>w[0]).join('').toUpperCase();
    portrait.append(monogram);button.append(portrait);track.append(button);
    button.onclick=()=>{if(!skipClick)choose(i,true)};
    return button;
  });
  function choose(value,focus=false){
    index=Math.max(0,Math.min(users.length-1,value));
    const a=users[index];if(selected!==a.user){password.value='';password.type='password';reveal.setAttribute('aria-label',text[12]);status.textContent=''}
    selected=a.user;$('#login-name').textContent=a.name||a.user;$('#login-handle').textContent='@'+a.user;
    items.forEach((item,i)=>{item.tabIndex=i===index?0:-1;item.setAttribute('aria-checked',String(i===index))});
    track.style.setProperty('--offset',index*items[0].offsetWidth+'px');
    previous.disabled=index===0;next.disabled=index===users.length-1;
    if(focus)items[index].focus({preventScroll:true});
    view.scrollLeft=0;
  }
  previous.onclick=()=>choose(index-1,true);next.onclick=()=>choose(index+1,true);
  track.onkeydown=e=>{
    const target={ArrowRight:index+1,ArrowLeft:index-1,Home:0,End:users.length-1}[e.key];
    if(target!==undefined){e.preventDefault();choose(target,true)}
  };
  view.onpointerdown=e=>{if(e.button===0&&e.isPrimary){skipClick=false;gesture={x:e.clientX,id:e.pointerId}}};
  view.onpointermove=e=>{
    if(gesture?.id!==e.pointerId)return;
    const delta=e.clientX-gesture.x;
    if(Math.abs(delta)>6){skipClick=true;view.setPointerCapture(e.pointerId);view.classList.add('dragging');track.style.setProperty('--drag',delta+'px')}
  };
  function end(e){
    if(gesture?.id!==e.pointerId)return;
    const delta=e.clientX-gesture.x;gesture=null;view.classList.remove('dragging');track.style.removeProperty('--drag');
    if(skipClick&&e.type==='pointerup'&&Math.abs(delta)>20)choose(index-Math.sign(delta)*Math.max(1,Math.round(Math.abs(delta)/items[0].offsetWidth)),true);
    setTimeout(()=>{skipClick=false},0);
  }
  view.onpointerup=end;view.onpointercancel=end;view.onpointerleave=e=>{if(!skipClick)gesture=null};
  choose(0);
}
async function load(){
  submit.disabled=true;
  try{
    const r=await fetch('/api/settings/accounts',{cache:'no-store'});if(!r.ok)throw Error();
    const {users}=await r.json();if(!users.length)throw Error();
    buildPicker(users);
    submit.disabled=false;
    await fetch('/api/boot/ready',{method:'POST',headers:{'x-tribo-boot':'ready'}});
  }catch{status.textContent=text[10]}
}
form.onsubmit=async e=>{
  e.preventDefault();submit.disabled=true;
  try{const r=await fetch('/api/settings/login',{method:'POST',headers:{'Content-Type':'application/json','x-tribo-greeter':challenge},body:JSON.stringify({user:selected,password:password.value})});
    if(!r.ok){status.textContent=text[r.status===429?11:9];submit.disabled=false}
  }catch{status.textContent=text[10];submit.disabled=false}
  finally{password.value=''}
};
load();
