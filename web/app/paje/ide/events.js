import {musicParts} from './music-design.js';
import {standardParts} from './standard.js';
const prefixes={...Object.fromEntries(musicParts.map(p=>[p.tag,p.prefix])),...Object.fromEntries(standardParts.map(part=>[part.tag,part.prefix])),'data-connection':'conexao','ui-toast':'aviso','ui-confirm':'confirmacao',button:'botao',input:'campo',label:'rotulo','paje-media-gallery':'galeria','paje-media-list':'lista'};
export const validName=name=>/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(name);
export function assignNames(nodes){
  const used=new Set(nodes.map(n=>n.name).filter(Boolean));
  for(const n of nodes){
    if(n.name)continue;
    let index=1;
    while(used.has(prefixes[n.tag]+index))index++;
    n.name=prefixes[n.tag]+index;used.add(n.name);
  }
}
export const videoDefaults={audio:true,fullscreen:true,authorization:false};
export const isVideo=n=>n?.tag.startsWith('paje-media-')&&n.source==='Videos';
export function eventNames(node){
  const names=new Set(['click','dblclick','mousedown','mouseup','mouseenter','mouseleave','pointerdown','pointerup','focus','blur','keydown','keyup']);
  const element=document.createElement(isVideo(node)?'video':node.tag);
  for(let obj=element;obj;obj=Object.getPrototypeOf(obj)){
    for(const key of Object.getOwnPropertyNames(obj))if(/^on[a-z]+$/.test(key))names.add(key.slice(2));
  }
  return [...names].sort();
}
export function componentCode(node,existing='',event){
  const binding='import {components} from "studio:components";\nconst componente = components['+JSON.stringify(node.name)+'];';
  const previous=/^(?:import \{components\} from "studio:components";\n)?const componente = (?:document\.getElementById\("[A-Za-z0-9_]+"\)|components\["[A-Za-z0-9_]+"\]);/m;
  let code=previous.test(existing)?existing.replace(previous,binding):binding+'\n\n'+existing;
  if(!previous.test(existing)&&/export\s+function\s+onClick\s*\(/.test(existing))code+='\ncomponente.addEventListener("click", event => onClick(event, componente));\n';
  if(isVideo(node)&&!code.includes('// @studio:video')){
    code+=`
// @studio:video
const autorizarReproducao = async video => {
  // Conecte aqui a autorização do seu aplicativo.
  return false;
};
for (const video of componente.querySelectorAll("video")) {
  const card = video.closest("figure");
  const iniciar = card.querySelector("[data-play]");
  if (video.dataset.silent === "true") {
    video.muted = true;
    video.addEventListener("volumechange", () => { if (!video.muted) video.muted = true; });
  }
  if (!iniciar) continue;
  iniciar.addEventListener("click", async () => {
    if (!video.paused) { video.pause(); iniciar.textContent = "Reproduzir"; return; }
    if (!video.src && !(await autorizarReproducao(video))) {
      card.querySelector("output").textContent = "Reprodução não autorizada.";
      return;
    }
    if (!video.src) video.src = video.dataset.src;
    await video.play();
    iniciar.textContent = "Pausar";
  });
  video.addEventListener("pause", () => { iniciar.textContent = "Reproduzir"; });
  card.querySelector("[data-expand]")?.addEventListener("click", () => {
    if (card.requestFullscreen) card.requestFullscreen();
  });
}
`;
  }
  if(event&&!code.includes('componente.addEventListener("'+event+'"')){
    code+='\ncomponente.addEventListener('+JSON.stringify(event)+', (event) => {\n  // Implemente a ação do componente aqui.\n}, true);\n';
  }
  return code;
}

export const rowSpan=node=>node.tag==='music-tracks'?9:node.tag==='music-library'?9:node.tag.startsWith('paje-media-')?4:1;
