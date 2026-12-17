import {standardHTML} from './standard.js';
import {componentCode,rowSpan,isVideo,videoDefaults} from './events.js';
const escape = value => String(value).replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);

export function generateForm(name, nodes, media, base) {
  const area = (r,n) => `grid-column:${r.x}/span ${r.w};grid-row:${r.y}/span ${rowSpan(n)}`;
  const styles = nodes.map((n,i) => `#item-${i}{${area(n.wide,n)}}`).join('\n') +
    '@media(max-width:600px){main{--cols:4}' +
    nodes.map((n,i) => `#item-${i}{${area(n.small,n).replace(/span 9$/,n.tag==='music-library'?'span 1':'span 8')}}`).join('\n') + '}';
  const controls = nodes.map((n,i) => {
    const title = escape(n.title);
    const id=escape(n.name),options={...videoDefaults,...n.video};
    let html;
    if(['ffmpeg-source','playlist-crud','data-connection'].includes(n.tag))return '';
    if(n.tag==='ui-toast')return `<output id="${id}" role="status" class="toast"></output>`;
    if(n.tag==='ui-confirm')return `<dialog id="${id}"><form method="dialog"><p></p><button value="cancel">Cancelar</button><button value="confirm">Excluir</button></form></dialog>`;
    if (n.tag.startsWith('music-')) html='<'+n.tag+' id="'+id+'"></'+n.tag+'>';
    else if (standardHTML(n)) html=standardHTML(n);
    else if (n.tag === 'input') html = `<div id="${id}-campo" class="campo"><label data-parte="label" for="${id}">${title}</label><input data-parte="input" id="${id}" aria-describedby="${id}-mensagem"><output data-parte="mensagem" id="${id}-mensagem" aria-live="polite"></output></div>`;
    else if (n.tag === 'label') html = `<span id="${id}">${title}</span>`;
    else if (n.tag === 'button') html = `<button id="${id}" type="button">${title}</button>`;
    else {
      const cards = media[n.source].map(item => {
        const src = escape(new URL(item.src || '',base).href);
        const custom=isVideo(n)&&(!options.fullscreen||options.authorization||!options.audio);
        const player=custom?`<video preload="metadata" playsinline disablepictureinpicture data-silent="${!options.audio}" ${options.audio?'':'muted'} ${options.authorization?'data-src':'src'}="${src}"></video><button data-play>Reproduzir</button>${options.fullscreen?'<button data-expand>Tela cheia</button>':''}<output aria-live="polite"></output>`:`<video controls preload="metadata" src="${src}"></video>`;
        const thumb = item.type === 'video' ? player :
          item.type === 'model' ? `<a href="${src}" download="${escape(item.title)}">Modelo 3D</a>` :
          `<img alt="" src="${src}">`;
        return `<figure>${thumb}<figcaption>${escape(item.title)}</figcaption></figure>`;
      }).join('');
      html = `<div id="${id}"><h2>${title}</h2><div class="${n.tag.endsWith('list')?'list':'gallery'}">${cards}</div></div>`;
    }
    return `<section id="item-${i}">${html}</section>`;
  }).join('\n');
  return `<!doctype html><html lang="pt-BR" data-theme="dark"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(name)}</title>
<link rel="stylesheet" href="${escape(base)}/paje-ui/css/paje.css">
<style>*{box-sizing:border-box}body{margin:0;padding:1rem;background:var(--paje-color-bg);color:var(--paje-color-text);font-family:var(--paje-font-sans)}main{--cols:12;display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));grid-auto-rows:36px}section{min-width:0;overflow:auto;padding:.35rem}button,input{font:inherit;color:inherit;background:var(--paje-color-surface);border:1px solid var(--paje-color-border);border-radius:var(--paje-radius-md);padding:.45rem}.gallery{display:flex;gap:.5rem;overflow:auto}.campo{display:flex;align-items:center;gap:.5rem}.campo input{flex:1;min-width:0}.campo output:empty{display:none}.campo[data-state=error],.campo[data-state=error] label{color:var(--paje-color-danger,red)}.campo[data-state=success],.campo[data-state=success] label{color:var(--paje-color-success,green)}figure{margin:0}figure img,figure video{width:8rem}h2{font-size:1rem}.toast:not(:empty){position:fixed;right:1rem;bottom:1rem;padding:.75rem;background:var(--paje-color-surface);border-inline-start:4px solid var(--paje-color-success,green)}.toast[data-state=error]{border-color:var(--paje-color-danger,red)}${styles}</style>
<main>${controls}</main><!--studio-entry--></html>`;
}
