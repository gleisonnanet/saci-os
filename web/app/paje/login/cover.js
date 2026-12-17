const locale=new URLSearchParams(location.search).get('lang');
const language=['pt-BR','en-US','es-ES'].includes(locale)?locale:'pt-BR';
document.documentElement.lang=language;
const labels={
  'pt-BR':['Sessão bloqueada','Seus aplicativos continuam abertos.','Voltar ao desktop'],
  'en-US':['Session locked','Your apps are still open.','Return to desktop'],
  'es-ES':['Sesión bloqueada','Tus aplicaciones siguen abiertas.','Volver al escritorio']
}[language];
document.querySelector('h2').textContent=labels[0];
document.querySelector('article p').textContent=labels[1];
const button=document.querySelector('button');
button.textContent=labels[2];
const input=document.querySelector('input');
input.placeholder={'pt-BR':'Senha','es-ES':'Contraseña','en-US':'Password'}[language];
input.setAttribute('aria-label',input.placeholder);
document.querySelector('form').onsubmit=async event=>{
  event.preventDefault();
  button.disabled=true;
  try{
    const response=await fetch('/api/session/unlock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential:input.value})});
    if(!response.ok)throw Error();
    parent.postMessage({type:'paje:resume'},location.origin);
  }catch{
    document.querySelector('[role=status]').textContent={'pt-BR':'Não foi possível desbloquear. Tente novamente.','en-US':'Unable to unlock. Try again.','es-ES':'No se pudo desbloquear. Inténtalo de nuevo.'}[language];
  }finally{input.value='';button.disabled=false;input.focus();}
};
let hour12=false
window.addEventListener('message',event=>{
  if(event.origin!==location.origin || event.source!==parent || event.data?.type!=='tribo:lock-view')return
  const view=event.data.appearance
  if(!view || typeof view!=='object')return
  const ambient=document.querySelector('.ambient')
  if(view.wallpaper==='desktop')ambient.style.background='linear-gradient(#0003,#0009),url("/desktop/wallpaper.png") center/cover'
  if(view.wallpaper==='dark')ambient.style.background='#151515'
  if(Number.isInteger(view.blur)&&view.blur>=0&&view.blur<=20){
    ambient.style.filter='blur('+view.blur+'px)'
    ambient.style.inset='-'+view.blur*2+'px'
  }
  document.querySelector('time').hidden=!view.show_clock
  document.querySelector('#lock-date').hidden=!view.show_date
  const user=document.querySelector('#lock-account')
  user.hidden=!view.show_account
  user.textContent=String(view.account||'')
  hour12=Boolean(view.hour12)
  tick()
})
function tick(){
  const now=new Date();
  document.querySelector('time').textContent=now.toLocaleTimeString(language,{hour:'2-digit',minute:'2-digit',hour12});
  document.querySelector('#lock-date').textContent=now.toLocaleDateString(language,{dateStyle:'full'});
}
tick();
setInterval(tick,1000);
