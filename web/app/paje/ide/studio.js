import {connectMusicPreview} from './music-preview.js';
import {beethovenForm,musicInspector} from './music-design.js';
import {standardHTML} from './standard.js';
import {globalEventBus} from '/paje-ui/js/core/EventBus.js';
import {appOrigin} from '/paje-ui/js/core/TriboOrigin.js';
import "./layout.js";
import {filesForForm,propertiesCode,initialEvents,eventCode,designerCode,migrateDesigner,migrateEvents} from './form-modules.js';
import './select-menu.js';
import {assignNames,validName as validComponentName,rowSpan,eventNames,isVideo,videoDefaults} from './events.js';
import {buildProject} from './project-build.js';
import {configureBindings,isService} from './bindings.js';
const endpoints=await (await fetch(new URL('./endpoints.json',import.meta.url))).json();
import {apps,collections} from './catalog.js';
import './media.js';
const $=id=>document.getElementById(id);
const canvas=$('canvas'), props=$('props'), status=document.querySelector('output');
const files=appOrigin(),bridge=document.createElement('iframe');
bridge.hidden=true;
let ready=false, nodes=[],selected=null,revision=null,dirty=false,version=0,project='',saving=false;
let galleryDefaults={...videoDefaults};
let layout='wide',columns=12;
const pending=new Map(),cache=new Map();
async function api(route,path,params={}){
  const response=await fetch('/api/apps/saci/'+route+'?'+new URLSearchParams({path,...params}),{cache:'no-store'});
  if(!response.ok)throw Error('Saci · HTTP '+response.status);
  return response.json();
}
function changed(){dirty=true;status.textContent='Alterações por salvar';}
function dimensions(){
  const small=$('resolution').value==='small'||($('resolution').value==='auto'&&canvas.parentElement.clientWidth<470);
  layout=small?'small':'wide';columns=small?4:12;canvas.classList.toggle('small',small);
}
function position(node){return node[layout];}
function place(node,x,y,w){
  w=Math.max(1,Math.min(columns,Math.round(w)));
  x=Math.max(1,Math.min(columns-w+1,Math.round(x)));
  y=Math.max(1,Math.min(100,Math.round(y)));
  const blocked=nodes.some(n=>{const r=position(n);return !isService(n)&&n!==node&&x<r.x+r.w&&x+w>r.x&&y<r.y+rowSpan(n)&&y+rowSpan(node)>r.y;});
  if(blocked){status.textContent='O espaço selecionado já está ocupado.';return false;}
  node[layout]={x,y,w};return true;
}
async function items(source){
  if(collections[source])return collections[source];
  if(!['Pictures','Videos','Models3D'].includes(source))return [];
  if(!cache.has(source))cache.set(source,(async()=>{
    const rows=await api('pastas',source);
    const supported=rows.filter(f=>f.type==='file'&&/\.(png|jpe?g|gif|webp|mp4|webm|ogv|gltf|glb)$/i.test(f.name));
    return Promise.all(supported.slice(0,12).map(async f=>{
      const model=/\.gl(tf|b)$/i.test(f.name),video=/\.(mp4|webm|ogv)$/i.test(f.name);
      const file=await api('conteudo',f.path,model?{model:'true'}:{}).catch(()=>({}));
      const src=model&&file.content?'data:model/gltf+json,'+encodeURIComponent(file.content):file.src||f.src;
      return {type:model?'model':video?'video':'image',src,title:f.name,subtitle:source};
    }));
  })().catch(e=>{cache.delete(source);throw e;}));
  return cache.get(source);
}
function inspector(){
  const node=nodes.find(n=>n.id===selected);props.hidden=!node;$('empty').hidden=!!node;
  drawEvents(node);configureBindings($('bindings'),node,nodes,endpoints,changed);musicInspector(node,nodes,$('bindings'),changed);
  $('tag').textContent=node?.name||'Formulário';
  if(!node)return;
  props.elements.source.closest('label').hidden=!node.tag.startsWith('paje-media-');
  props.querySelector('.numbers').hidden=isService(node);
  $('tag').textContent=node.name;
  for(const [key,value] of Object.entries({...node,...position(node)}))if(props.elements.namedItem(key))props.elements.namedItem(key).value=value;
  props.elements.x.max=columns;props.elements.w.max=columns;
}
function render(){
  dimensions();$('tray').replaceChildren();assignNames(nodes);canvas.replaceChildren();$('objects').replaceChildren();
  for(const node of nodes){
    const box=document.createElement('section'),widget=document.createElement(node.tag),r=position(node);
    box.className=node.tag.startsWith('paje-media-')?'block':'block basic';box.tabIndex=0;box.draggable=!document.body.classList.contains('preview');
    box.style.gridColumn=r.x+' / span '+r.w;box.style.gridRow=r.y+' / span '+rowSpan(node);box.dataset.id=node.id;
    box.setAttribute('aria-selected',String(node.id===selected));
    box.onclick=()=>{selected=node.id;for(const b of document.querySelectorAll('#canvas>.block,#tray>.block'))b.setAttribute('aria-selected',String(b===box));for(const el of $('objects').children)el.setAttribute('aria-pressed',String(el.dataset.id===selected));inspector();};
    const entry=document.createElement('button');entry.textContent=node.name;entry.title=node.title;entry.dataset.id=node.id;
    entry.setAttribute('aria-pressed',String(selected===node.id));
    entry.onclick=()=>{box.focus();box.scrollIntoView({block:'nearest'});};
    const eventEditor=()=>{if(!isService(node)&&!document.body.classList.contains('preview'))openHandler(node);};
    entry.ondblclick=box.ondblclick=eventEditor;
    box.onkeydown=e=>{if(e.key==='Enter'&&e.target===box)eventEditor();};
    $('objects').append(entry);box.onfocus=box.onclick;
    box.ondragstart=e=>e.dataTransfer.setData('application/x-paje-node',node.id);
    if(isService(node)){
      box.textContent=node.name+' · '+node.title;$('tray').append(box);continue;
    }
    canvas.append(box);
    if(node.tag.startsWith('music-')){box.textContent=node.title;box.classList.add('music-design');continue;}
    const control=standardHTML(node);
    if(control){box.innerHTML=control;continue;}
    box.append(widget);
    if(['button','label','input'].includes(node.tag)){
      widget.tabIndex=-1;if(node.tag==='input')widget.placeholder=node.title;else widget.textContent=node.title;
      continue;
    }
    items(node.source).then(items=>{if(widget.isConnected){widget.collection={title:node.title,items};if(!items.length)widget.append('Nenhum arquivo compatível.');}}).catch(e=>{widget.textContent=e.message;});
  }
  $('count').textContent=nodes.length+' componentes';inspector();
}
function add(part,x=1,y=null){
  const node={...part,id:crypto.randomUUID()};if(isVideo(node))node.video={...galleryDefaults};
  for(const [key,max] of [['wide',12],['small',4]]){
    node[key]={x:1,y:Math.max(1,...nodes.map(n=>n[key].y+rowSpan(n))),w:Math.min(max,rowSpan(node)===4?max:node.tag==='input'?4:2)};
  }
  if(!isService(node)&&y!==null&&!place(node,x,y,Math.min(columns-x+1,columns===4?4:6)))return;
  nodes.push(node);selected=node.id;changed();render();
}
let category='paje';
function palette(){
  for(const tab of $('source').children)tab.setAttribute('aria-pressed',String(tab.value===category));
  $('parts').replaceChildren();
  apps[category].parts.forEach((part,i)=>{
    const b=document.createElement('button'),small=document.createElement('small');
    b.className='palette-component';b.title=part.title;b.setAttribute('aria-label',part.title);
    const icon=document.createElement('span');icon.className='palette-icon';icon.textContent=({'paje-media-gallery':'▦','paje-media-list':'☷',button:'▭',input:'▱',label:'A'})[part.tag];
    const caption=document.createElement('span');caption.textContent=part.title;b.append(icon,caption);b.draggable=true;
    b.onclick=()=>add(part);b.ondragstart=e=>e.dataTransfer.setData('application/x-paje-part',JSON.stringify([category,i]));
    $('parts').append(b);
  });
}
$('tray').ondragover=e=>e.preventDefault();
$('tray').ondrop=e=>{
  e.preventDefault();const raw=e.dataTransfer.getData('application/x-paje-part');if(!raw)return;
  const [category,index]=JSON.parse(raw),part=apps[category]?.parts[index];
  if(part&&isService(part))add(part);
};
canvas.ondragover=e=>e.preventDefault();
canvas.ondrop=e=>{
  e.preventDefault();if(document.body.classList.contains('preview'))return;
  const rect=canvas.getBoundingClientRect(),x=1+Math.floor((e.clientX-rect.left)/rect.width*columns),y=1+Math.floor((e.clientY-rect.top)/36);
  const id=e.dataTransfer.getData('application/x-paje-node'),node=nodes.find(n=>n.id===id);
  if(node){if(place(node,x,y,position(node).w)){changed();render();}return;}
  const part=e.dataTransfer.getData('application/x-paje-part');
  if(part){const [app,i]=JSON.parse(part);if(apps[app]?.parts[i])add(apps[app].parts[i],x,y);}
};
canvas.closest('.form-canvas').addEventListener('click',e=>{
  if(!e.target.closest('.block')){selected=null;canvas.querySelectorAll('[aria-selected=true]').forEach(el=>el.setAttribute('aria-selected','false'));$('objects').querySelectorAll('[aria-pressed=true]').forEach(el=>el.setAttribute('aria-pressed','false'));inspector();}
});
props.onchange=e=>{
  if(!e.target.name)return;
  const node=nodes.find(n=>n.id===selected);if(!node)return;
  const k=e.target.name;
  if(k==='name'&&(!validComponentName(e.target.value)||nodes.some(n=>n!==node&&n.name===e.target.value))){
    status.textContent='Escolha um ID único começando com letra, usando letras, números ou sublinhado.';inspector();return;
  }
  if(['x','y','w'].includes(k)){
    const r={...position(node),[k]:Number(e.target.value)||1};
    if(!place(node,r.x,r.y,r.w)){inspector();return;}
  }else node[k]=e.target.value;
  changed();render();
};
$('remove').onclick=()=>{nodes=nodes.filter(n=>n.id!==selected);selected=null;changed();render();};
$('preview').onclick=async()=>{if(!await closeCode())return;const on=document.body.classList.toggle('preview');$('preview').textContent=on?'Designer':'Prévia';render();};
$('resolution').onchange=render;
new ResizeObserver(()=>{const prev=layout;dimensions();if(prev!==layout)render();}).observe(canvas.parentElement);
let layoutPath=null, targetFolder='', dialogAction='project';
const validName=/^[\p{L}][\p{L}\p{N} _-]{0,47}$/u;
function documentPath(){return layoutPath?'Projects/'+project+'/layouts/'+layoutPath:'Projects/'+project+'.studio.json';}
function refreshTree(){
  $('rootName').textContent=project;
  showFolder('Projects/'+project,$('tree'));
}
let sourceLayout=null;
const formDirs=()=> (sourceLayout||layoutPath||'Principal.studio.json').replace(/\.studio\.json$/,'').split('/');
const sourceDir=()=>['Projects',project,'src',...formDirs()].join('/');
async function listOptional(path){
  let folder='Projects';
  for(const name of path.split('/').slice(1)){
    const rows=await api('pastas',folder);
    if(!rows.some(f=>f.type==='dir'&&f.name===name))return [];
    folder+='/'+name;
  }
  return api('pastas',folder);
}
async function writeModule(key,dirs,name,content,revision){
  const id=crypto.randomUUID();
  try{
    const result=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('O Saci não respondeu.')),15000);
      pending.set(id,msg=>{clearTimeout(timer);resolve(msg);});
      bridge.contentWindow.postMessage({id,project:key,artifactDirs:dirs,sourceFile:name,content,revision},files);
    });
    if(result.error)throw Error(result.error);
  }finally{pending.delete(id);}
}
const musicFiles=['player.js','player.css','audio-api.js','capas.js'];
async function digest(source){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source));
  return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
}
const backendFiles=['app.py','routes.py','schemas.py','models.py','database.py','repository.py','biblioteca.py'];
let syncQueue=Promise.resolve();
function syncModules(){
  const ticket=version,key=project,dir=sourceDir(),dirs=formDirs(),controls=structuredClone(nodes);
  const task=async()=>{
    if(!ready||ticket!==version)return;
    const rows=await listOptional(dir),sources={};
    const srcRoot='Projects/'+key+'/src';
    const bus=(await listOptional(srcRoot)).find(file=>file.name==='barramento.js');
    if(bus)sources['barramento.js']=(await api('conteudo',bus.path)).content;
    if(!bus||sources['barramento.js']==="import {globalEventBus} from \"./EventBus.js\";\n\n// Compatibilidade com os eventos DOM j\u00e1 usados pelos servi\u00e7os gerados.\nexport const barramento = {\n  on: (tipo, ouvir) => globalEventBus.on(tipo, ouvir),\n  emit: (tipo, dados) => globalEventBus.emit(tipo, dados),\n  dispatchEvent(evento) {\n    globalEventBus.emit(evento.type, evento.detail);\n    return true;\n  },\n  addEventListener(tipo, ouvir) {\n    return globalEventBus.on(tipo, detail => ouvir(new CustomEvent(tipo, {detail})));\n  }\n};\n"||sources['barramento.js']==="// Uma inst\u00e2ncia por projeto em execu\u00e7\u00e3o, compartilhada pelos m\u00f3dulos.\nexport const barramento = new EventTarget();\n"){
      const response=await fetch(new URL('./barramento.js',import.meta.url));
      if(!response.ok)throw Error('Barramento indisponível');
      sources['barramento.js']=(await response.text()).replace('/paje-ui/js/core/EventBus.js','./EventBus.js');
      await writeModule(key,[],'barramento.js',sources['barramento.js'],bus);
    }
    const runtimeRow=(await listOptional(srcRoot)).find(file=>file.name==='EventBus.js');
    const runtime=await fetch('/paje-ui/js/core/EventBus.js');
    if(!runtime.ok)throw Error('Barramento do Tribo indisponível');
    sources['EventBus.js']=await runtime.text();
    if(!runtimeRow)await writeModule(key,[],'EventBus.js',sources['EventBus.js']);
    else{
      const saved=(await api('conteudo',runtimeRow.path)).content;
      if(saved!==sources['EventBus.js'])await writeModule(key,[],'EventBus.js',sources['EventBus.js'],runtimeRow);
    }
    const musical=controls.some(n=>n.tag==='ffmpeg-source'||n.tag==='playlist-crud');
    const backendDir=['backend'];
    const backendRows=await listOptional(srcRoot+'/backend');
    const legacyBackend=await listOptional('Projects/'+key+'/dist/backend');
    for(const name of backendFiles.filter(name=>name!=='biblioteca.py'||musical)){
      const row=backendRows.find(file=>file.name===name);
      const existing=row||legacyBackend.find(file=>file.name===name);
      let content;
      if(existing)content=(await api('conteudo',existing.path)).content;
      const upgrade=musical&&existing&&['biblioteca.py','app.py'].includes(name)&&['73f0e4d3f9ccdf4086c28d42ecd1e8cad40a8fe48ec5e594916ab3ac4d1a5498', '168b3d7eab6da5f2ec7cf8fa9b6710a8c8ca91edff4f5a6d15e41d4ad1c3faa5', 'e774156972c0e7e6d2ae6a30e689f592a86b7d04e22e68a6694ab9ca4792422d', '16310ca07c2053ed0aecd18fbbd03a1d89338e578fc03c09de04bbe3bbebc824', 'ce79dccec2c50708ece6efdab27ea953b51a2ce1f7c6aa3cbe73dd47f124e754'].includes(await digest(content));
      if(!existing||upgrade){
        const template=await fetch(new URL((name==='biblioteca.py'?'templates/music/':'templates/backend/')+name.replace('.py','.txt'),import.meta.url));
        if(!template.ok)throw Error('Modelo de backend ausente: '+name);
        content=await template.text();
      }
      const attach=musical&&name==='app.py'&&!content.includes('from .biblioteca import music_router');
      if(attach)content+='\nimport os\nfrom .biblioteca import music_router\nworkspace=Path(os.environ.get("WORKSPACE",Path.home().parent/"Workspace"))\napp.include_router(music_router(workspace,Path.home()/".cache/paje"))\n';
      if(!row||upgrade||attach)await writeModule(key,backendDir,name,content,row);
      sources['backend/'+name]=content;
    }
    if(musical){
      for(const name of musicFiles){
        const row=rows.find(file=>file.name===name);
        const saved=row?(await api('conteudo',row.path)).content:null;
        if(row&&!(({"player.js": ["083138be565c8274e98c2b7208e0e344134dabc8ac81d29b9d278029665eaec9", "8842a51be2629aebebb259a257302dcb57db84a49bbc2fc021265e732ee3e157", "cc43c2e2edd75a33237247392a0e654bfb6ba0357744bcb90ce24d923a40a908", "9fe2f0707168a3db370bac383655267e4aba282a0684682c04233c4637704f2c", "672867db026ccdf971e9ce159553478cbd7e2962b2275c6e5123b0f9a5db2d61", "fe964cbb3884ba037d84c9323a501cc83f61506858852c7ba58d34eedea4277f"], "player.css": ["5459aa5bb105c92876bdab9f77a5e1d4f9eb310e32ec3280559ec91c22fe4df3", "e2edd0897ee3170b49634a21204234424b8a338d114bbebefc5052d70861ea65", "5ab250737829e0284b102cf34f2f69147eea876285da863d00ad67a611a98483"]}[name]||[]).includes(await digest(saved)))&&!(name==='player.js'&&['74f855b976a8927db426990753c2bbab37fbcd790244b3ce93ca88d7a45d98de', '8879c355123ea1effc917d5b0a4f0fbca174c0d86cdcc9161429019895b6fd6e', '6e61dd3dc60d517e824a77715df62b572f62ed0112ea82841668c25d9f0c4e6f'].includes(await digest(saved))))sources[name]=saved;
        else{
          const response=await fetch(new URL('templates/music/'+name,import.meta.url));
          if(!response.ok)throw Error('Componente de áudio indisponível: '+name);
          sources[name]=await response.text();
          if(name==='player.js')sources[name]=sources[name].replace('./barramento.js','../'.repeat(dirs.length)+'barramento.js');
          await writeModule(key,dirs,name,sources[name],row);
        }
      }
    }
    for(const name of filesForForm){
      const row=rows.find(f=>f.name===name);
      const original=row?(await api('conteudo',row.path)).content:'';
      let value=original;
      if(name==='propriedades.js')value=propertiesCode(controls,original);
      if(name==='servico.js'&&(!row||Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(original))),byte=>byte.toString(16).padStart(2,'0')).join('')==='f6eb1ddc4cbf4de20a59ae714d2bd95480c911380ae44105c48b28aea501bed1')){
        const response=await fetch(new URL('./servico.js',import.meta.url));
        if(!response.ok)throw Error('Serviço do formulário indisponível');
        value=(await response.text()).replace('./barramento.js','../'.repeat(dirs.length)+'barramento.js');
      }
      if(name==='designer.js')value=row?migrateDesigner(original):designerCode;
      if(name==='eventos.js'){
        if(!row){
          const legacy=new Map();
          for(const f of await listOptional('Projects/'+key+'/events')){
            const id=f.name.replace(/\.js$/,'');
            if(controls.some(n=>n.id===id))legacy.set(id,(await api('conteudo',f.path)).content);
          }
          value=initialEvents(controls,legacy);
        }else value=migrateEvents(original);
        for(const n of controls){
          if(isVideo(n)||value.includes('// <componente '+n.id+'>'))value=eventCode(value,n,null);
        }
      }
      if(ticket!==version)return;
      if(!row||value!==original)await writeModule(key,dirs,name,value,row);
      sources[name]=value;
    }
    return sources;
  };
  const result=syncQueue.then(task);syncQueue=result.catch(()=>{});return result;
}
async function discard(message){
  const dialog=$('discardDialog');if(dialog.open)return false;
  $('discardText').textContent=message;dialog.returnValue='';
  const decision=new Promise(resolve=>dialog.addEventListener('close',()=>resolve(dialog.returnValue==='discard'),{once:true}));
  dialog.showModal();return decision;
}
async function canSwitch(){return !saving&&(!(dirty||handler&&codeText!==handler.value)||await discard('Descartar alterações do documento atual?'));}
async function open(key,requested,blank=false){
  document.querySelectorAll('.package-source').forEach(tab=>tab.remove());$('code').hidden=false;handler=null;galleryDefaults={...videoDefaults};$('screen').textContent='Tela principal';
  if(editing){editing=false;$('editor').hidden=true;canvas.closest('.viewport').hidden=false;props.inert=false;$('parts').inert=false;$('code').textContent='Código';}
  const ticket=++version;project=key;selected=null;revision=null;nodes=[];dirty=false;cache.clear();render();
  sourceLayout=null;layoutPath=requested||null;targetFolder=layoutPath?.includes('/')?layoutPath.slice(0,layoutPath.lastIndexOf('/')+1):'';
  $('save').disabled=true;
  try{
    const listing=await api('pastas','Projects');
    if(requested===undefined&&listing.some(f=>f.name===key&&f.type==='dir')){
      const files=await api('pastas','Projects/'+key);
      if(files.some(f=>f.name==='layouts'&&f.type==='dir')&&!listing.some(f=>f.name===key+'.studio.json'))layoutPath='Principal.studio.json';
    }
    const path=documentPath(), parent=path.slice(0,path.lastIndexOf('/'));
    const entries=blank?[]:layoutPath?await listOptional(parent):listing;
    const existing=entries.find(f=>f.path===path);
    $('path').textContent=path;$('screen').textContent=layoutPath||'Principal';
    localStorage.setItem('studio.lastProject',key);
    if(listing.some(f=>f.name===key&&f.type==='dir'))refreshTree();else{$('rootName').textContent=key;$('tree').replaceChildren();}

    const content=existing?JSON.parse((await api('conteudo',path)).content):null;
    if(ticket!==version)return;
    for(const f of listing){
      const match=/^([\p{L}][\p{L}\p{N} _-]{0,47})\.studio\.json$/u.exec(f.name);
      if(match&&![...$('project').options].some(o=>o.value===match[1]))$('project').add(new Option(match[1],match[1]));
    }
    if(content)validate(content);
    if(content){sourceLayout=content.sourceLayout||layoutPath;nodes=content.nodes;galleryDefaults={...videoDefaults,...content.galleryDefaults};}
    else if(!content&&key==='Beethoven'&&(!layoutPath||layoutPath==='Principal.studio.json')){layoutPath='Principal.studio.json';nodes=beethovenForm();}
    else if(!layoutPath&&['Boitata','Pulse','Saci'].includes(key)){
      const part=(key==='Pulse'?apps.music:key==='Boitata'?apps.boitata:apps.saci).parts[0];
      nodes=[{...part,id:crypto.randomUUID(),wide:{x:1,y:1,w:12},small:{x:1,y:1,w:4}}];
    }
    if(!$('terminal').hidden)loadProjectTerminal();
    revision=existing;selected=nodes[0]?.id;render();status.textContent=existing?'Projeto aberto':'Novo projeto';$('save').disabled=false;if(ready){await syncModules();if(ticket===version)refreshTree();}
  }catch(e){status.textContent=e.message;}
}
$('project').onchange=async e=>{
  if(saving||((dirty||(handler&&handler.value!==codeText))&&!await discard('Descartar as alterações deste projeto?'))){e.target.value=project;return;}
  open(e.target.value);
};
window.addEventListener('message',e=>{
  if(e.origin!==files||e.source!==bridge.contentWindow)return;
  if(e.data?.type==='studio:ready'){ready=true;if(project&&!$('save').disabled)syncModules().then(refreshTree).catch(err=>status.textContent=err.message);}
  if(e.data?.type==='studio:saved')pending.get(e.data.id)?.(e.data);
});
$('save').onclick=async()=>{
  if(handler){await saveHandler();return;}
  if(!await closeCode())return;
  if(!ready){status.textContent='A conexão com o Saci ainda não está disponível.';return;}
  const id=crypto.randomUUID(),content=JSON.stringify({version:1,nodes,galleryDefaults,sourceLayout},null,2);
  saving=true;$('save').disabled=true;
  try{
    const result=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('O Saci não respondeu.')),12000);
      pending.set(id,data=>{clearTimeout(timer);resolve(data);});
      bridge.contentWindow.postMessage({id,project,layoutPath,content,revision},files);
    });
    if(result.error)throw Error(result.error);
    revision=await api('item',documentPath());await syncModules();refreshTree();
    dirty=JSON.stringify({version:1,nodes,galleryDefaults,sourceLayout},null,2)!==content;status.textContent=dirty?'Alterações por salvar':'Salvo no Workspace';
  }catch(e){status.textContent=e.message;}finally{pending.delete(id);saving=false;$('save').disabled=false;}
};
function askName(action){
  if(saving||!ready)return;
  dialogAction=action;
  $('newRepoRow').hidden=action!=='project';$('newRepo').required=action==='project';$('newRepo').value='';$('newRepo').pattern=repoPattern;
  $('templateRow').hidden=action!=='project';$('templateChoice').value='blank';
  $('nameLabel').textContent=action==='project'?'Nome do projeto':(action==='folder'?'Nova pasta em ':'Novo formulário em ')+project+'/layouts/'+targetFolder;
  $('formName').value='';$('newDialog').returnValue='';$('newDialog').showModal();
}
$('createProject').onclick=()=>askName('project');
$('new').onclick=()=>askName('layout');
$('mkdir').onclick=()=>askName('folder');
$('newDialog').onclose=async()=>{
  if($('newDialog').returnValue!=='create')return;
  const name=$('formName').value.trim();
  try{
    if(!validName.test(name))throw Error('Use até 48 letras, espaços, números, hífens ou sublinhados. Comece com uma letra.');
    if(dialogAction==='folder'){
      const id=crypto.randomUUID(),directoryPath=targetFolder+name;
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{pending.delete(id);reject(Error('O Saci não respondeu.'));},12000);
        pending.set(id,data=>{clearTimeout(timer);pending.delete(id);data.error?reject(Error(data.error)):resolve();});
        bridge.contentWindow.postMessage({id,project,content:'',directoryPath},files);
      });
      targetFolder=directoryPath+'/';refreshTree();status.textContent='Pasta selecionada: layouts/'+targetFolder;return;
    }
    if(!await canSwitch())return;
    if(dialogAction==='project'){
      const listing=await api('pastas','Projects');
      if([...$('project').options].some(o=>o.value===name)||listing.some(f=>f.name===name||f.name===name+'.studio.json'))throw Error('Esse projeto já existe.');
      await writeModule(name,[],'projeto.json',projectOrigin($('newRepo').value));
      $('project').add(new Option(name,name));$('project').value=name;await open(name,'Principal.studio.json',true);
      if($('templateChoice').value==='music'){nodes=beethovenForm();render();}
    }else{
      const rel=targetFolder+name+'.studio.json';
      const root=(await api('pastas','Projects')).some(f=>f.name===project);
      if(root&&(await api('pastas','Projects/'+project)).some(f=>f.name==='layouts')){
        const list=await api('pastas','Projects/'+project+'/layouts/'+targetFolder.replace(/\/$/,''));
        if(list.some(f=>f.name===name+'.studio.json'))throw Error('Já existe um formulário com esse nome.');
      }
      await open(project,rel,true);
    }
    if($('projects').open)$('projects').close();changed();await $('save').onclick();
  }catch(e){status.textContent=e.message;}
};
window.addEventListener('message',event=>{
  const dialog=$('runDialog');
  if(dialog.open&&nodes.some(n=>n.tag==='ffmpeg-source'))connectMusicPreview(event,dialog.querySelector('iframe'),bridge);
  if(!dialog.open||event.source!==dialog.querySelector('iframe').contentWindow||event.data?.type!=='studio:evento')return;
  const {tipo,dados}=event.data;
  if(typeof tipo!=='string'||tipo.length>120)return;
  globalEventBus.emit('studio:evento',{projeto:project,tipo,dados});
});
globalEventBus.on('studio:evento',({projeto,tipo,dados})=>{
  if(projeto===project)status.textContent=[tipo,dados?.metodo,dados?.url,dados?.mensagem||dados?.status].filter(Boolean).join(' · ').slice(0,500);
});
$('closeRun').onclick=()=>$('runDialog').close();
$('runDialog').onclose=()=>$('runDialog').querySelector('iframe').removeAttribute('srcdoc');
$('generate').onclick=async()=>{
  if(saving||!ready)return;
  if(handler){await saveHandler();if(handler.value!==codeText)return;}
  if(!await closeCode())return;
  if(dirty||!revision){await $('save').onclick();if(dirty||!revision)return;}
  const id=crypto.randomUUID();
  saving=true;document.querySelector('.ide-workspace').inert=true;document.querySelector('.palette').inert=true;document.querySelector('.ide-toolbar').inert=true;
  try{
    const folders=await api('pastas','Projects');
    const contents=folders.some(f=>f.name===project)?await api('pastas','Projects/'+project):[];
    const sources=await syncModules(),media={};
    for(const node of nodes){
      if(node.tag.startsWith('paje-media-')&&!media[node.source])media[node.source]=await items(node.source);
    }
    const build=await buildProject(project,nodes,media,location.origin,endpoints,sources);
    const artifactDirs=layoutPath&&layoutPath!=='Principal.studio.json'?layoutPath.replace(/\.studio\.json$/,'').split('/'):[];
    let dist='Projects/'+project+'/dist', outputFiles=contents.some(f=>f.name==='dist')?await api('pastas',dist):[];
    for(const dir of artifactDirs){dist+='/'+dir;outputFiles=outputFiles.some(f=>f.name===dir&&f.type==='dir')?await api('pastas',dist):[];}
    for(const [relative,content] of build.files){
      const path=relative.split('/'),artifact=path.pop();
      const directory=[...artifactDirs,...path];
      const list=path.length?(await api('pastas',dist+'/'+path.join('/')).catch(()=>[])):outputFiles;
      const previous=list.find(f=>f.name===artifact);
      if(previous&&relative==='requirements.txt')continue;
      if(new TextEncoder().encode(content).length>3*1024*1024)throw Error('Arquivo muito grande: '+relative);
      const result=await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('O Saci não respondeu.')),15000);
        pending.set(id,data=>{clearTimeout(timer);resolve(data);});
        bridge.contentWindow.postMessage({id,project,artifact,artifactDirs:directory,content,revision:previous},files);
      });
      if(result.error)throw Error(relative+' · '+result.error);
    }
    $('runTitle').textContent=project;$('runDialog').querySelector('iframe').srcdoc=build.preview;$('runDialog').showModal();
    status.textContent='Gerado em '+dist+'/index.html';
  }catch(e){status.textContent=e.message;}finally{
    pending.delete(id);saving=false;document.querySelector('.ide-workspace').inert=false;document.querySelector('.palette').inert=false;document.querySelector('.ide-toolbar').inert=false;
  }
};
for(const key of ['paje','standard','data','audio','music','boitata','saci']){
  const tab=document.createElement('button');tab.className='palette-tab';tab.value=key;tab.textContent=apps[key].name;tab.onclick=()=>{category=key;palette();};$('source').append(tab);
}
palette();
const [port,token]=(sessionStorage.getItem('paje-local')||'').split('.');
const origin=/^\d+$/.test(port)?'http://127.0.0.1:'+port:null;
let editing=false,codeText='',handler=null;
async function openSource(name,node,event){
  if(!origin||!ready||saving)return;
  if(editing&&!await closeCode())return;
  const ticket=version;
  try{
    const sources=await syncModules();
    if(!sources||ticket!==version)return;
    const path=(backendFiles.includes(name)?'Projects/'+project+'/src/backend':name==='barramento.js'?'Projects/'+project+'/src':sourceDir())+'/'+name,revision=await api('item',path);
    const saved=(await api('conteudo',path)).content;
    if(ticket!==version)return;
    const draft=node?eventCode(saved,node,event):saved;
    handler={path,revision,name,value:saved,draft,event,componentId:node?.id};editing=true;codeText=draft;
    canvas.closest('.viewport').hidden=true;props.inert=true;$('parts').inert=true;$('editor').hidden=false;
    markSourceTab(name);$('code').textContent=name;$('code').classList.add('active');$('screen').classList.remove('active');$('path').textContent=path;
    if(!$('editor').hasAttribute('src'))$('editor').src=origin+'/terminal/studio-editor.html';else updateEditor();
  }catch(e){status.textContent=e.message;}
}
function showPackageTabs(){
  $('code').hidden=true;
  for(const name of [...filesForForm,...(nodes.some(n=>n.tag==='ffmpeg-source')?musicFiles:[]),'barramento.js']){
    if(document.querySelector('.package-source[data-file="'+name+'"]'))continue;
    const tab=document.createElement('button');
    tab.className='editor-tab package-source';
    tab.dataset.file=name;
    tab.textContent=name;
    tab.onclick=()=>{if(handler?.name!==name)openSource(name);};
    $('count').before(tab);
  }
  if(!editing)openSource('designer.js');
  markSourceTab(handler?.name);
}
function markSourceTab(name){
  for(const tab of document.querySelectorAll('.package-source'))tab.classList.toggle('active',tab.dataset.file===name);
}
const openHandler=(node,event='click')=>openSource('eventos.js',node,event);
async function saveHandler(){
  if(!ready||saving||!handler)return;
  const current=handler,id=crypto.randomUUID(),value=codeText;
  saving=true;$('save').disabled=true;
  try{
    await writeModule(project,backendFiles.includes(current.name)?['backend']:current.name==='barramento.js'?[]:formDirs(),current.name,value,current.revision);
    current.revision=await api('item',current.path);current.value=value;current.draft=value;status.textContent=current.name+' salvo no Workspace';
  }catch(e){status.textContent=e.message;}finally{pending.delete(id);saving=false;$('save').disabled=false;}
}
function updateEditor(){if(!handler)return;codeText=handler.draft;$('editor').contentWindow.postMessage({type:'studio:model',language:backendFiles.includes(handler.name)?'python':handler.name.endsWith('.css')?'css':'javascript',value:codeText,event:handler?.event,componentId:handler?.componentId},origin);}
async function closeCode(){
  if(!editing)return true;
  if(saving)return false;
  if(handler){if(codeText!==handler.value&&!await discard('Descartar alterações no JavaScript?'))return false;handler=null;$('screen').textContent=layoutPath||'Principal';$('path').textContent=documentPath();}
  editing=false;markSourceTab(null);$('editor').hidden=true;canvas.closest('.viewport').hidden=false;props.inert=false;
  $('code').textContent='Código';$('code').classList.remove('active');$('screen').classList.add('active');$('parts').inert=false;render();return true;
}
$('code').onclick=()=>openSource('designer.js');
function loadProjectTerminal(){
  if(!origin||!project)return;
  const url=new URL('/terminal/',origin);
  url.searchParams.set('project',project);
  if($('terminal').src!==url.href)$('terminal').src=url.href;
}
for(const button of document.querySelectorAll('[data-view]'))button.onclick=()=>{
  for(const tab of document.querySelectorAll('[data-view]')){
    $(tab.dataset.view).hidden=tab!==button;
    tab.setAttribute('aria-pressed',String(tab===button));
  }
  if(button.id==='term')loadProjectTerminal();
};
document.querySelector('[data-view="build-messages"]').click();
window.addEventListener('message',e=>{
  if(e.origin!==origin)return;
  if(e.source===$('editor').contentWindow){
    if(e.data?.type==='studio:editor-ready')updateEditor();
    if(e.data?.type==='studio:code'){codeText=e.data.value;if(handler)status.textContent='JavaScript por salvar';else changed();}
  }else if(e.source===$('terminal').contentWindow&&e.data?.type==='paje:pedir-sessao'){
    e.source.postMessage({type:'paje:autorizar',token,theme:document.documentElement.dataset.theme,lang:document.documentElement.lang},origin);
  }
});
function validate(doc){
  if(doc?.version!==1||!Array.isArray(doc.nodes)||doc.nodes.length>100)throw Error('Estrutura de tela inválida');
  const ids=new Set();
  for(const n of doc.nodes){
    if(!n||!Object.values(apps).some(app=>app.parts.some(part=>part.tag===n.tag))||typeof n.title!=='string'||typeof n.id!=='string'||ids.has(n.id)||!['albums','recent','Pictures','Videos','Models3D','Music'].includes(n.source))throw Error('Componente inválido');
    if(n.name!==undefined&&(!validComponentName(n.name)||doc.nodes.some(other=>other!==n&&other.name===n.name)))throw Error('ID de componente inválido ou repetido');
    ids.add(n.id);
    for(const [key,max] of [['wide',12],['small',4]]){
      const r=n[key];if(!r||![r.x,r.y,r.w].every(Number.isInteger)||r.x<1||r.w<1||r.x+r.w-1>max||r.y<1||r.y>100)throw Error('Posição fora da grade');
    }
  }
}
const treeState=new Map();
async function showFolder(path,container){
  container.textContent='…';
  try{
    const list=await api('pastas',path);
    container.replaceChildren();
    const root='Projects/'+project;
    const order={layouts:0,src:1,dist:3};
    list.sort((a,b)=>{
      if(path===root)return (order[a.name]??2)-(order[b.name]??2)||a.name.localeCompare(b.name);
      return a.type===b.type?a.name.localeCompare(b.name):a.type==='dir'?-1:1;
    });
    for(const file of list){
      if(file.type==='dir'){
        const folder=document.createElement('details'),label=document.createElement('summary'),children=document.createElement('div');
        const group=path===root?{layouts:'Formulários',src:'Código-fonte',dist:'Aplicativo gerado'}[file.name]:null;
        label.textContent=group||file.name;
        label.title=file.path;
        label.classList.add('tree-dir');
        if(file.path===sourceDir()){label.classList.add('form-package');label.title='Pacote do formulário '+file.name;}
        folder.append(label,children);
        const base='Projects/'+project+'/layouts';
        const inside=file.path===base||file.path.startsWith(base+'/');
        const relative=file.path===base?'':file.path.slice(base.length+1);
        label.onclick=async event=>{
          if(folder.open)return;
          const prefix='Projects/'+project+'/src/';
          if(file.path.startsWith(prefix)&&file.path!==sourceDir()){
            const rel=file.path.slice(prefix.length)+'.studio.json';
            const entries=await listOptional(file.path);
            if(filesForForm.every(name=>entries.some(entry=>entry.name===name))&&await canSwitch()){
              const legacy=rel==='Principal.studio.json'&&(await api('pastas','Projects')).some(entry=>entry.name===project+'.studio.json');
              await open(project,legacy?null:rel);
              showPackageTabs();
              return;
            }
          }
          if(file.path===sourceDir()){
            
            showPackageTabs();
          }
          if(inside){targetFolder=relative?relative+'/':'';status.textContent='Pasta selecionada: layouts/'+targetFolder;}};
        folder.ontoggle=()=>{treeState.set(file.path,folder.open);if(folder.open)showFolder(file.path,children);};
        if(inside){
          label.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-studio-file'))e.preventDefault();};
          label.ondrop=async e=>{
            e.preventDefault();const from=e.dataTransfer.getData('application/x-studio-file');
            if(from==='Principal.studio.json'){status.textContent='O formulário de entrada permanece na raiz de layouts.';return;}
            if(!from||saving||dirty||handler&&codeText!==handler.value){status.textContent='Salve o documento antes de movê-lo.';return;}
            const id=crypto.randomUUID();saving=true;
            try{
              await new Promise((resolve,reject)=>{
                const timer=setTimeout(()=>{pending.delete(id);reject(Error('O Saci não respondeu.'));},12000);
                pending.set(id,r=>{clearTimeout(timer);pending.delete(id);r.error?reject(Error(r.error)):resolve();});
                bridge.contentWindow.postMessage({id,project,content:'',layoutPath:from,moveTo:relative},files);
              });
              if(from===layoutPath)await open(project,[relative,from.split('/').pop()].filter(Boolean).join('/'));else refreshTree();
              status.textContent='Formulário movido.';
            }catch(err){status.textContent=err.message;}finally{saving=false;}
          };
        }
        folder.open=treeState.get(file.path)??(sourceDir().startsWith(file.path+'/')||file.path===base);
        container.append(folder);
      }else{
        const base='Projects/'+project+'/layouts/';
        const layoutFile=file.path.startsWith(base)&&file.name.endsWith('.studio.json');
        const eventFile=(backendFiles.includes(file.name)&&file.path==='Projects/'+project+'/src/backend/'+file.name)||file.path==='Projects/'+project+'/src/barramento.js'||file.path===sourceDir()+'/'+file.name&&[...filesForForm,...musicFiles].includes(file.name);
        const el=document.createElement(layoutFile||eventFile?'button':'span');el.textContent=file.name;el.title=file.path;el.classList.add('tree-file');el.dataset.kind=file.name.split('.').pop();
        if(layoutFile){el.draggable=true;el.ondragstart=e=>e.dataTransfer.setData('application/x-studio-file',file.path.slice(base.length));}
        if(layoutFile)el.onclick=async()=>{if(await canSwitch())open(project,file.path.slice(base.length));};
        if(eventFile)el.onclick=()=>openSource(file.name);
        container.append(el);
      }
    }
    if(!list.length)container.textContent='Pasta vazia';
  }catch(e){container.textContent=e.message;}
}

for(const item of document.querySelectorAll('[data-action]'))item.onclick=()=>{
  item.closest('details').open=false;if(item.dataset.action==='projects')showProjects();else $(item.dataset.action).click();
};
$('screen').onclick=()=>{if(editing)closeCode();};
$('eventsTab').onclick=()=>{$('props').inert=true;$('props').style.display='none';$('eventAction').hidden=false;$('propertiesTab').classList.remove('active');$('eventsTab').classList.add('active');};
$('propertiesTab').onclick=()=>{$('props').inert=false;$('props').style.display='';$('eventAction').hidden=true;$('propertiesTab').classList.add('active');$('eventsTab').classList.remove('active');};
function drawEvents(node){
  $('eventList').replaceChildren();$('videoOptions').hidden=!isVideo(node);$('eventFilter').disabled=!node;
  if(!node||isService(node))return;
  for(const check of $('videoOptions').querySelectorAll('[data-option]'))check.checked=({...videoDefaults,...node.video})[check.dataset.option];
  for(const name of eventNames(node).filter(s=>s.includes($('eventFilter').value.toLowerCase()))){
    const button=document.createElement('button');button.type='button';button.textContent='on'+name;
    button.ondblclick=()=>openHandler(node,name);
    button.onkeydown=e=>{if(e.key==='Enter')openHandler(node,name);};
    $('eventList').append(button);
  }
}
$('eventFilter').oninput=()=>drawEvents(nodes.find(n=>n.id===selected));
$('videoOptions').onchange=e=>{
  const node=nodes.find(n=>n.id===selected);if(!isVideo(node)||!e.target.dataset.option)return;
  node.video={...videoDefaults,...node.video,[e.target.dataset.option]:e.target.checked};changed();
};
$('applyVideos').onclick=()=>{
  const current=nodes.find(n=>n.id===selected);if(!isVideo(current))return;
  galleryDefaults={...videoDefaults,...current.video};for(const n of nodes.filter(isVideo))n.video={...galleryDefaults};
  changed();
};
new MutationObserver(()=>{$('formTitle').textContent=$('screen').textContent;}).observe($('screen'),{childList:true});
new MutationObserver(()=>{const line=document.createElement('div');line.textContent=status.textContent;$('history').prepend(line);while($('history').children.length>12)$('history').lastChild.remove();}).observe(status,{childList:true});
const projectMenu=document.createElement('button');projectMenu.textContent='Abrir outro projeto…';document.querySelector('.ide-menu details:last-child div').prepend(projectMenu);
projectMenu.onclick=()=>{projectMenu.closest('details').open=false;showProjects();};
const registry=await (await fetch('/api/loja/apps')).json();
const linked=registry.apps?.find(a=>a.id==='saci')?.modo==='desenvolvimento';
bridge.src=files+(linked?'/live':'')+'/app/saci/studio-files.html';document.body.append(bridge);
const listing=await api('pastas','Projects');
for(const dir of listing.filter(row=>row.type==='dir'&&validName.test(row.name))){
  if([...$('project').options].some(o=>o.value===dir.name))continue;
  const children=await api('pastas',dir.path).catch(()=>[]);
  if(children.some(f=>f.name==='layouts'&&f.type==='dir'))$('project').add(new Option(dir.name,dir.name));
}
const last=localStorage.getItem('studio.lastProject');
if([...$('project').options].some(o=>o.value===last))$('project').value=last;
for(const file of listing){
  const name=file.name.replace(/\.studio\.json$/,'');
  if(name!==file.name&&validName.test(name)&&![...$('project').options].some(option=>option.value===name))$('project').add(new Option(name,name));
}
function showProjects(){
  $('projectList').replaceChildren();
  for(const option of $('project').options){
    const button=document.createElement('button');button.textContent=option.text;
    button.onclick=async()=>{if(!await canSwitch())return;$('projects').close();$('project').value=option.value;await open(option.value);};
    $('projectList').append(button);
  }
  $('backProject').hidden=!project;
  $('projects').showModal();
}
$('backProject').onclick=()=>$('projects').close();
$('projects').oncancel=e=>{if(!project)e.preventDefault();};
$('createProject').onclick=()=>askName('project');
showProjects();

const runPreview=$('runDialog').querySelector('iframe');
function previewTheme(){
  runPreview.contentWindow?.postMessage({type:'studio:tema',theme:document.documentElement.dataset.theme},'*');
}
runPreview.addEventListener('load',previewTheme);
new MutationObserver(previewTheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
window.addEventListener('message',event=>{
  if(event.source===parent&&event.origin===location.origin&&event.data?.type==='paje:tema'&&['light','dark','high-contrast'].includes(event.data.theme))document.documentElement.dataset.theme=event.data.theme;
});
if(parent!==window)parent.postMessage({type:'paje:theme-request'},location.origin);
$('maximizeRun').onclick=()=>$('runDialog').classList.toggle('expanded');

const repoPattern='[a-zA-Z0-9](?:[a-zA-Z0-9\\-]{0,37}[a-zA-Z0-9])?/[a-zA-Z0-9_][a-zA-Z0-9._\\-]{0,99}';
function projectOrigin(input){
  const repo=input.trim();
  if(!new RegExp('^'+repoPattern+'$').test(repo)||repo.includes('..'))throw Error('Informe conta/repositório do GitHub.');
  return JSON.stringify({versao:1,github:{publicador:repo.split('/')[0],repositorio:repo}},null,2)+'\n';
}
let originRevision,originProject;
$('editOrigin').onclick=async event=>{
  event.currentTarget.closest('details').open=false;
  if(!project||!ready)return;
  originProject=project;originRevision=null;
  $('originRepo').value='';$('originRepo').pattern=repoPattern;$('originStatus').textContent='Carregando…';
  $('saveOrigin').disabled=true;$('originDialog').showModal();
  try{
    originRevision=(await listOptional('Projects/'+project)).find(row=>row.name==='projeto.json');
    if(originRevision){
      const saved=await api('conteudo',originRevision.path);
      $('originRepo').value=JSON.parse(saved.content).github.repositorio;
    }
    $('originStatus').textContent='';$('saveOrigin').disabled=false;
  }catch(error){$('originStatus').textContent=error.message;}
};
$('cancelOrigin').onclick=()=>$('originDialog').close();
$('originDialog').querySelector('form').onsubmit=async event=>{
  event.preventDefault();$('saveOrigin').disabled=true;
  try{
    await writeModule(originProject,[],'projeto.json',projectOrigin($('originRepo').value),originRevision);
    $('originDialog').close();status.textContent='Repositório vinculado';refreshTree();
  }catch(error){$('originStatus').textContent=error.message;}
  finally{$('saveOrigin').disabled=false;}
};
