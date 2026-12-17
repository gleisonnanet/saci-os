import {generateForm} from './generate.js';

const moduleURL = code => 'data:text/javascript;charset=utf-8,'+encodeURIComponent(code);
const textAsset = async path => {
  const response=await fetch(new URL(path,import.meta.url));
  if(!response.ok)throw Error('Arquivo do gerador indisponível: '+path);
  return response.text();
};
export async function buildProject(project,nodes,media,base,endpoints,sources){
  const files=new Map(Object.entries(sources));
  const links=nodes.filter(n=>n.tag==='data-connection').map(n=>{
    const endpoint=endpoints[n.endpoint];
    if(!endpoint)throw Error(n.name+': selecione um endpoint.');
    const link={endpoint:n.endpoint,messageField:n.messageField||'message',question:n.question||'Excluir {valor}?'};
    for(const [role,tag] of Object.entries({button:'button',input:'input',toast:'ui-toast',...(endpoint.method==='DELETE'?{dialog:'ui-confirm'}:{})})){
      const target=nodes.find(x=>x.id===n[role]&&x.tag===tag);
      if(!target)throw Error(n.name+': falta a ligação '+role+'.');
      link[role]=target.name;
    }
    return link;
  });
  const musical=nodes.some(n=>n.tag.startsWith('music-'));
  if(musical){
    for(const n of nodes.filter(n=>n.tag.startsWith('music-'))){
      const tag=n.tag==='music-library'?'playlist-crud':'ffmpeg-source';
      if(!nodes.some(p=>p.tag===tag&&(!n.provider||p.id===n.provider)))throw Error(n.title+' precisa de '+tag+' na bandeja.');
    }
    const backend=files.get('backend/app.py');
    if(!backend.includes('from .biblioteca import music_router'))files.set('backend/app.py',backend+'\nimport os\nfrom .biblioteca import music_router\nworkspace=Path(os.environ.get("WORKSPACE",Path.home().parent/"Workspace"))\napp.include_router(music_router(workspace,Path.home()/".cache/paje"))\n');
  }
  let entry=sources['designer.js'];
  let previewEntry=entry;
  const substitute=(code,file,url)=>code.replaceAll('"./'+file+'"',()=>JSON.stringify(url)).replaceAll("'./"+file+"'",()=>JSON.stringify(url));
  const busURL=moduleURL(substitute(sources['barramento.js'],'EventBus.js',moduleURL(sources['EventBus.js'])));
  const flattenBus=code=>code.replace(/(["'])(?:\.\.\/)+barramento\.js\1/g,'"./barramento.js"');
  for(const name of ['servico.js','eventos.js','designer.js','propriedades.js'])files.set(name,flattenBus(files.get(name)));
  if(musical)files.set('player.js',flattenBus(files.get('player.js')));
  entry=files.get('designer.js');
  previewEntry=substitute(entry,'barramento.js',busURL);
  const serviceURL=moduleURL(substitute(files.get('servico.js'),'barramento.js',busURL));
  const propsURL=moduleURL(substitute(files.get('propriedades.js'),'barramento.js',busURL));
  const eventsURL=moduleURL(substitute(substitute(substitute(files.get('eventos.js'),'barramento.js',busURL),'propriedades.js',propsURL),'servico.js',serviceURL));
  previewEntry=substitute(previewEntry,'servico.js',serviceURL);
  previewEntry=substitute(substitute(previewEntry,'propriedades.js',propsURL),'eventos.js',eventsURL);
  if(links.length){
    const actions=await textAsset('actions.js');
    files.set('actions.js',actions);files.set('endpoints.json',JSON.stringify(endpoints,null,2));
    const services='import {connectActions} from "./actions.js";\nimport {Servico as ServicoDeDados} from "./servico.js";\n';
    const bind='connectActions(formulario,endpoints,'+JSON.stringify(links,null,2)+',ServicoDeDados);\n';
    entry+='\n'+services+'const endpoints=await (await fetch("./endpoints.json")).json();\n'+bind;
    previewEntry+='\n'+substitute(substitute(services,'servico.js',serviceURL),'actions.js',moduleURL(actions))+'const endpoints='+JSON.stringify(endpoints)+';\n'+bind;
  }
    files.set('requirements.txt','fastapi>=0.110,<1\nsqlalchemy>=2,<3\nuvicorn>=0.25,<1\n');
  files.set('designer.js',entry);
  // A prévia isolada e o pacote offline recebem a mesma edição do Pajé UI.
  const stylesheet=new URL('/paje-ui/css/paje.css',base);
  const readStyle=async url=>{
    const response=await fetch(url,{cache:'no-store'});
    if(!response.ok)throw Error('Estilo do Tribo indisponível: '+url.pathname);
    return response.text();
  };
  const master=await readStyle(stylesheet);
  const sheets=[...master.matchAll(/@import url\('([^']+)'\);/g)];
  const sharedCSS=(await Promise.all(sheets.map(match=>readStyle(new URL(match[1],stylesheet))))).join('\n');
  const page=generateForm(project,nodes,media,base).replace(/<link rel="stylesheet" href="[^"]*\/paje-ui\/css\/paje.css">/,()=>'<style>'+sharedCSS+'</style>');
  const html=src=>page.replace('<!--studio-entry-->',()=>'<script type="module" src="'+src+'"></script>');
  files.set('index.html',html('./designer.js').replace('</html>',musical?'<link rel="stylesheet" href="./player.css"><script type="module" src="./player.js"></script></html>':'</html>'));
  previewEntry='\nimport {barramento as eventosDaPrevia} from '+JSON.stringify(busURL)+';\n'+
    `eventosDaPrevia.observe?.((tipo,dados) => {
      try { parent.postMessage({type:"studio:evento",tipo,dados}, ${JSON.stringify(base)}); }
      catch { parent.postMessage({type:"studio:evento",tipo}, ${JSON.stringify(base)}); }
    });\n`+previewEntry;
  let previewPlayer=files.get('player.js')||'';
  if(musical){
    previewPlayer=substitute(previewPlayer,'audio-api.js',moduleURL(files.get('audio-api.js')));
    previewPlayer=substitute(previewPlayer,'capas.js',moduleURL(files.get('capas.js')));
    previewPlayer=substitute(previewPlayer,'barramento.js',busURL);
  }
  const themeListener="<script>addEventListener('message',e=>{if(e.source===parent&&e.data?.type==='studio:tema'&&['dark','light','high-contrast'].includes(e.data.theme))document.documentElement.dataset.theme=e.data.theme;});</script>";
  const preview=html(moduleURL(previewEntry)).replace('<main>',themeListener+'<main>').replace('</html>',musical?'<link rel="stylesheet" href="data:text/css,'+encodeURIComponent(files.get('player.css'))+'"><script type="module" src="'+moduleURL(previewPlayer)+'"></script></html>':'</html>');
  return {files,preview};
}
