const menus=[...document.querySelectorAll('.ide-menu details')];
const closeMenus=()=>menus.forEach(menu=>menu.open=false);
document.addEventListener('pointerdown',event=>{
  for(const menu of menus)if(!menu.contains(event.target))menu.open=false;
});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeMenus();});
if(parent!==window && document.referrer && new URL(document.referrer).origin===location.origin){
  document.body.classList.add('host-menu');
  parent.postMessage({type:'paje:menu-register',items:menus.map((m,i)=>({id:'studio-'+i,label:m.querySelector('summary').textContent}))},location.origin);
  window.addEventListener('message',event=>{
    if(event.source!==parent||event.origin!==location.origin||event.data?.type!=='paje:menu-action')return;
    const index=menus.findIndex((_,i)=>event.data.action==='studio-'+i);
    if(index<0)return;
    const open=!menus[index].open;
    closeMenus();menus[index].open=open;
    if(open){
      const anchor=parent.document.querySelectorAll('.paje-topbar-menu button')[index];
      const panel=menus[index].querySelector('div');
      if(anchor && window.frameElement){
        const x=anchor.getBoundingClientRect().left-window.frameElement.getBoundingClientRect().left;
        panel.style.left=Math.max(0,Math.min(x,innerWidth-panel.offsetWidth))+'px';
      }
      panel.querySelector('button').focus();
    }
  });
}
const app=document.querySelector('.ide-app');
for(const handle of document.querySelectorAll('.split')){
  const side=handle.dataset.pane;
  const key='studio.layout.'+side;
  const apply=size=>{
    const vertical=side==='bottom';
    const limit=vertical?innerHeight*.48:innerWidth*.32;
    size=Math.round(Math.max(vertical?46:96,Math.min(limit,size)));
    app.style.setProperty('--'+side,size+'px');
    handle.setAttribute('aria-valuenow',size);
    return size;
  };
  if(localStorage.getItem(key))apply(Number(localStorage.getItem(key)));
  const size=()=>side==='bottom'?document.querySelector('.ide-bottom').offsetHeight:
    (side==='left'?handle.previousElementSibling:handle.nextElementSibling).offsetWidth;
  handle.onkeydown=e=>{
    const delta=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1})[e.key];
    if(!delta)return;
    e.preventDefault();localStorage.setItem(key,apply(size()+delta*(side==='left'?12:-12)));
  };
  handle.onpointerdown=e=>{
    const initial=size(),coordinate=ev=>side==='bottom'?ev.clientY:ev.clientX,start=coordinate(e);
    handle.setPointerCapture(e.pointerId);
    handle.onpointermove=ev=>apply(initial+(coordinate(ev)-start)*(side==='left'?1:-1));
    handle.onlostpointercapture=()=>{handle.onpointermove=null;localStorage.setItem(key,size());};
  };
}
