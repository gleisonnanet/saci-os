import {request} from "./audio-api.js";
import {artwork} from "./capas.js";
import {barramento} from "./barramento.js";
// Os três componentes compartilham o catálogo e o transporte de áudio do formulário.
const nav=document.querySelector('music-library');
const gallery=document.querySelector('music-tracks');
const player=document.querySelector('music-player');
const state={tracks:[], playlists:[], query:'', album:null, list:null, liked:false, likes:null, current:null, queue:[], seq:0};
const audio=new Audio();
const format=seconds=>Number.isFinite(seconds)?Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0'):'—';
function element(tag,text,cls){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
function button(label,action,cls){
  const b=element('button',label,cls);b.type='button';b.onclick=()=>Promise.resolve(action()).catch(report);return b;
}
function report(error){barramento.emit('musica:erro',{mensagem:error.message});if(player)player.querySelector('[role=status]').textContent=error.message;}
const albumName=t=>t.album||'Sem álbum';
function visible(){
  const query=state.query.toLocaleLowerCase();
  const ids=state.liked?state.likes?.faixas||[]:state.list?.faixas;
  return state.tracks.filter(t=>(!ids||ids.includes(t.path))&&(!state.album||albumName(t)===state.album)&&[t.title,t.artist,t.album].join(' ').toLocaleLowerCase().includes(query));
}
function selectView(album=null,list=null,liked=false){Object.assign(state,{album,list,liked});render();}
async function reloadLists(){
  state.playlists=await request('playlists');
  state.likes=state.playlists.find(p=>p.nome==='♥');
  if(state.list)state.list=state.playlists.find(p=>p.id===state.list.id)||null;
}
async function toggleTrack(t,list){
  if(!list){await request('playlists',{},'POST',{nome:'♥',faixas:[t.path]});await reloadLists();}
  else{
    const faixas=list.faixas.includes(t.path)?list.faixas.filter(p=>p!==t.path):[...list.faixas,t.path];
    await request('playlists/'+list.id,{},'PUT',{nome:list.nome,faixas});await reloadLists();
  }
  render();
}
function renderNav(){
  if(!nav)return;
  const menu=element('div',undefined,'music-menu'), library=element('div',undefined,'my-library');
  const choose=(label,action,icon)=>{const item=button('',action,'nav-item');const mark=element('span',icon,'glyph');
    const paths={'⌂':'M3 10 12 3l9 7v10h-6v-7H9v7H3z','⌕':'M21 21l-6-6M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0'};
    if(paths[icon]){
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');
      svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','18');svg.setAttribute('height','18');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','2');path.setAttribute('d',paths[icon]);svg.append(path);mark.replaceChildren(svg);
    }
    item.append(mark,element('strong',label));return item;};
  menu.append(choose('Início',()=>{state.query='';gallery.querySelector('input').value='';selectView();},'⌂'),
    choose('Buscar',()=>gallery.querySelector('input').focus(),'⌕'));
  const heading=element('header');const create=button('+',()=>editList());create.setAttribute('aria-label','Criar playlist');
  heading.append(element('h2','Sua biblioteca'),create);library.append(heading);
  library.append(choose('Todas as músicas',()=>{selectView();gallery.querySelector('.track')?.scrollIntoView({block:'start'});},'♫'),
    choose('Curtidas',()=>selectView(null,null,true),'♥'));
  for(const list of state.playlists.filter(p=>p.nome!=='♥'))library.append(choose(list.nome,()=>selectView(null,list),'♬'));
  nav.replaceChildren(menu,library);
}
function editList(list,remove=false){
  const dlg=element('dialog'),form=element('section');
  const title=element('h2',remove?'Excluir playlist':list?'Renomear playlist':'Criar playlist');
  const input=element('input');input.maxLength=120;input.value=list?.nome||'';input.placeholder='Nome da playlist';input.required=true;
  const cancel=button('Cancelar',()=>dlg.close());
  const save=element('button',remove?'Excluir':'Salvar');save.type='button';
  form.append(title,remove?element('p',list.nome):input,cancel,save);dlg.append(form);document.body.append(dlg);
  dlg.onclose=()=>dlg.remove();
  save.onclick=async e=>{e.preventDefault();const nome=input.value.trim();if(!remove&&(!nome||nome==='♥'))return;
    save.disabled=true;
    try{await request(list?'playlists/'+list.id:'playlists',{},remove?'DELETE':list?'PUT':'POST',remove?undefined:{nome,faixas:list?.faixas||[]});await reloadLists();dlg.close();render();}catch(err){report(err);save.disabled=false;}
  };input.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();save.click();}};dlg.showModal();
}
function renderGallery(){
  if(!gallery)return;
  const area=gallery.querySelector('.results');area.replaceChildren();
  const rows=visible(),name=state.liked?'Curtidas':state.list?.nome||state.album||'Sua biblioteca';
  const home=!state.album&&!state.list&&!state.liked&&!state.query;
  area.append(element('h1',home?'Início':name));
  if(home){
    const shortcuts=element('div',undefined,'shortcuts');
    const shortcut=(title,icon,action)=>{const tile=button('',action);tile.append(element('span',icon,'glyph'),element('strong',title));shortcuts.append(tile);};
    shortcut('Curtidas','♥',()=>selectView(null,null,true));
    for(const list of state.playlists.filter(p=>p.nome!=='♥').slice(0,5))shortcut(list.nome,'♬',()=>selectView(null,list));
    for(const album of [...new Set(rows.map(albumName))].slice(0,6-shortcuts.children.length))shortcut(album,'♫',()=>selectView(album));
    area.append(shortcuts);
  }
  if(state.list)area.append(button('Renomear',()=>editList(state.list)),button('Excluir playlist',()=>editList(state.list,true)));
  if(!state.album&&!state.list&&!state.liked&&!state.query){
    const albums=new Map();for(const t of rows)if(!albums.has(albumName(t))||(!albums.get(albumName(t)).cover&&t.cover))albums.set(albumName(t),t);
    const cards=element('div',undefined,'album-grid');
    for(const [album,t] of albums){const card=button('',()=>selectView(album),'album');card.append(artwork(t),element('strong',album),element('small',t.artist||'Álbum local'));cards.append(card);}
    area.append(element('h2','Álbuns'),cards);
  }
  area.append(element('h2',rows.length+' faixas'));
  if(!rows.length)area.append(element('p',state.tracks.length?'Nenhuma faixa nesta seleção.':'Nenhuma faixa encontrada em Workspace/Music.'));
  for(const t of rows){
    const row=element('div',undefined,'track');
    const play=button('',()=>start(t,rows),'track-play');play.title='Reproduzir '+t.title;
    const label=element('span');label.append(element('strong',t.title),element('small',t.artist||'Artista desconhecido'));play.append(artwork(t),label);
    const like=button('',()=>toggleTrack(t,state.likes),'paje-icon-button paje-favorite');
    like.setAttribute('aria-pressed',String(!!state.likes?.faixas.includes(t.path)));
    like.setAttribute('aria-label','Curtir '+t.title);like.title=like.getAttribute('aria-label');
    const add=element('select',undefined,'paje-select');add.setAttribute('aria-label','Editar playlists de '+t.title);add.add(new Option('Playlist',''));
    for(const p of state.playlists.filter(p=>p.nome!=='♥'))add.add(new Option((p.faixas.includes(t.path)?'✓ ':'')+p.nome,String(p.id)));
    add.onchange=()=>toggleTrack(t,state.playlists.find(p=>p.id===Number(add.value))).catch(report);
    row.append(play,element('small',format(t.duration)),like,add);area.append(row);
  }
}
function render(){renderNav();renderGallery();}
let mediaURL='';
async function start(t,queue){
  const seq=++state.seq;audio.pause();state.current=t;state.queue=[...queue];nowPlaying();if(player)player.querySelector('output').textContent='';
  try{
    const chunks=[];let offset=0,mime;
    do{
      const part=await request('audio',{path:t.path,offset});
      if(seq!==state.seq)return;
      if(!part.chunk.byteLength||!part.size)throw Error('Resposta de áudio incompleta');
      chunks.push(part.chunk);offset+=part.chunk.byteLength;mime=part.mime;
      if(offset>=part.size)break;
    }while(true);
    const old=mediaURL;mediaURL=URL.createObjectURL(new Blob(chunks,{type:mime}));audio.src=mediaURL;if(old)URL.revokeObjectURL(old);
    await audio.play();barramento.emit('musica:reproduzindo',{titulo:t.title,caminho:t.path});nowPlaying();
  }catch(e){if(seq===state.seq)report(e);}
}
function skip(delta){
  const i=state.queue.findIndex(t=>t.path===state.current?.path)+delta;
  if(state.queue[i])return start(state.queue[i],state.queue);
}
function nowPlaying(){if(!player)return;const info=player.querySelector('.now');info.replaceChildren(artwork(state.current),element('strong',state.current?.title||'Selecione uma faixa'));const toggle=player.querySelector('.toggle');toggle.dataset.icon=audio.paused?'play':'pause';toggle.setAttribute('aria-label',audio.paused?'Reproduzir':'Pausar');}
function setupPlayer(){
  if(!player)return;
  const seek=element('input');seek.type='range';seek.min=0;seek.max=0;seek.step=.1;seek.setAttribute('aria-label','Posição na faixa');seek.oninput=()=>{if(Number.isFinite(audio.duration))audio.currentTime=Number(seek.value);};
  const volume=element('input');volume.type='range';volume.min=0;volume.max=1;volume.step=.01;volume.value=1;volume.setAttribute('aria-label','Volume');volume.oninput=()=>audio.volume=Number(volume.value);
  const time=element('small','0:00'),end=element('small','0:00');
  const transport=element('div',undefined,'transport'),controls=element('div',undefined,'play-controls'),timeline=element('div',undefined,'timeline');
  const previous=button('',()=>skip(-1)),next=button('',()=>skip(1)),toggle=button('',()=>state.current?(audio.paused?audio.play():audio.pause()):visible()[0]&&start(visible()[0],visible()),'toggle');
  previous.title='Faixa anterior';next.title='Próxima faixa';toggle.title='Reproduzir ou pausar';
  for(const [control,icon] of [[previous,'previous'],[toggle,'play'],[next,'next']]){
    control.classList.add('paje-icon-button');control.dataset.icon=icon;control.setAttribute('aria-label',control.title);
  }
  controls.append(previous,toggle,next);timeline.append(time,seek,end);transport.append(controls,timeline);
  const volumeBox=element('label',undefined,'volume');const speaker=element('span',undefined,'paje-control-icon');speaker.dataset.icon='volume';speaker.setAttribute('aria-hidden','true');volumeBox.title='Volume';volumeBox.append(speaker,volume);
  player.append(element('div',undefined,'now'),transport,volumeBox);
  audio.ondurationchange=()=>end.textContent=format(audio.duration);
  const status=element('output');status.setAttribute('role','status');player.append(status);
  audio.ontimeupdate=()=>{seek.max=Number.isFinite(audio.duration)?audio.duration:0;seek.value=audio.currentTime;time.textContent=format(audio.currentTime);};
  audio.onplay=audio.onpause=nowPlaying;audio.onended=()=>skip(1);audio.onerror=()=>report(Error('Não foi possível decodificar esta faixa.'));nowPlaying();
}
async function init(){
  setupPlayer();
  if(gallery){const input=element('input');input.type='search';input.placeholder='Buscar músicas, artistas e álbuns';input.oninput=()=>{state.query=input.value;renderGallery();};gallery.append(input,element('div',undefined,'results'));}
  state.tracks=await request('faixas');await reloadLists();render();
  for(const [i,t] of state.tracks.entries()){
    try{Object.assign(t,await request('detalhes',{path:t.path}));}
    catch(error){if(i===0)report(error);}
    if(i%12===0)renderGallery();
  }
  render();
}
init().catch(report);
