import {componentCode,isVideo} from './events.js';

export const filesForForm=['designer.js','eventos.js','propriedades.js','servico.js'];
export function propertiesCode(nodes,previous=''){
  const start='// <componentes>',end='// </componentes>';
  const controls=nodes.filter(node=>!['data-connection','ffmpeg-source','playlist-crud'].includes(node.tag));
  const calls=[],methods=[];
  for(const node of controls){
    const id=JSON.stringify(node.name);
    const method='carregar_'+node.name;
    calls.push('    this.'+method+'(raiz, ausentes);');
    const lines=['  '+method+'(raiz, ausentes) {',
      '    const elemento = raiz.getElementById('+id+');',
      '    this['+id+'] = elemento;',
      '    if (!elemento) ausentes.push('+id+');'];
    if(node.tag==='input'){
      lines.push('    const container = raiz.getElementById('+JSON.stringify(node.name+'-campo')+');',
        '    const input = container?.querySelector(\'[data-parte="input"]\');',
        '    const label = container?.querySelector(\'[data-parte="label"]\');',
        '    const mensagem = container?.querySelector(\'[data-parte="mensagem"]\');',
        '    this.$partes['+id+'] = {container, input, label, mensagem};');
      for(const part of ['container','input','label','mensagem'])
        lines.push('    if (!'+part+') ausentes.push('+JSON.stringify(node.name+'.'+part)+');');
    }
    methods.push(...lines,'  }','');
  }
  const block=[start,'export class Componentes {','  constructor(raiz, ausentes = []) {',
    '    this.$partes = Object.create(null);',...calls,'  }','',...methods,`
  static async carregar(raiz) {
    if (raiz.readyState === "loading") {
      await new Promise(resolve => raiz.addEventListener("DOMContentLoaded", resolve, {once: true}));
    }
    const ausentes = [];
    const componentes = new Componentes(raiz, ausentes);
    if (ausentes.length) console.warn("Componentes ausentes após carregar o formulário:", ausentes);
    return componentes;
  }
}`,end].join('\n');
  if(!previous)return block+'\n';
  const a=previous.indexOf(start),b=previous.indexOf(end);
  if(a<0||b<a)throw Error('Preserve os marcadores <componentes> e </componentes> em propriedades.js.');
  return previous.slice(0,a)+block+previous.slice(b+end.length);
}

export function eventCode(source,node,kind,legacy=''){
  const start='  // <componente '+node.id+'>',end='  // </componente '+node.id+'>';
  const a=source.indexOf(start),b=source.indexOf(end);
  let body;
  if(a>=0&&b>a){
    body=source.slice(a+start.length,b).trim();
    body=body.replace(/const componente = componentes\["[A-Za-z0-9_]+"\];/,'const componente = componentes['+JSON.stringify(node.name)+'];');
  }else{
    body=componentCode(node,legacy)
      .replace(/^import \{components\} from "studio:components";\n/m,'')
      .replace(/^const componente = components\[/m,'const componente = componentes[')
      .replace(/\bexport\s+(?=(?:async\s+)?function\s+onClick\b)/g,'');
    body='{\n'+body.trim()+'\n}';
  }
  if(kind&&!body.includes('componente.addEventListener("'+kind+'"')){
    body=body.trimEnd().slice(0,-1)+'\ncomponente.addEventListener('+JSON.stringify(kind)+', (event) => {\n  // Implemente a ação aqui.\n});\n}';
  }
  body=body.replace(/^\{(?:if \(componentes\[[^\n]+?\]\) \{)?\n/, 'if (componentes['+JSON.stringify(node.name)+']) {\n').replace(/^if \(componentes\["[A-Za-z0-9_]+"\]\) \{/, 'if (componentes['+JSON.stringify(node.name)+']) {');
  const block=start+'\n'+body+'\n'+end;
  if(a>=0&&b>a)return source.slice(0,a)+block+source.slice(b+end.length);
  const at=source.indexOf('  // <novos eventos>');
  if(at<0)throw Error('O arquivo de eventos precisa do marcador <novos eventos> para inserir um evento.');
  return source.slice(0,at)+block+'\n'+source.slice(at);
}
export function initialEvents(nodes,legacy){
  let code='export const registrarEventos = (componentes) => {\n  // <novos eventos>\n};\n';
  for(const n of nodes)if(legacy.has(n.id)||isVideo(n))code=eventCode(code,n,null,legacy.get(n.id));
  return code;
}
const oldImport='import {componentes} from "./propriedades.js";';
const classImport='import {Componentes} from "./propriedades.js";';
const createComponents='const componentes = await Componentes.carregar(document);';

export const designerCode=`${classImport}
import {registrarEventos} from "./eventos.js";

export const iniciarFormulario = async () => {
  ${createComponents}
  registrarEventos(componentes);
  return componentes;
};

export const formulario = await iniciarFormulario();
`;

export function migrateDesigner(source){
  source=source.replace('export const iniciarFormulario = () => {','export const iniciarFormulario = async () => {')
    .replace('const componentes = new Componentes(document);',createComponents)
    .replace('export const formulario = iniciarFormulario();','export const formulario = await iniciarFormulario();');
  if(!source.includes(oldImport))return source;
  return source.replace(oldImport,classImport)
    .replace('  registrarEventos();','  '+createComponents+'\n  registrarEventos(componentes);\n  return componentes;')
    .replace(/^iniciarFormulario\(\);$/m,'export const formulario = await iniciarFormulario();');
}

export function migrateEvents(source){
  return source.replace(oldImport+'\n','')
    .replace('export const registrarEventos = () =>','export const registrarEventos = (componentes) =>');
}
