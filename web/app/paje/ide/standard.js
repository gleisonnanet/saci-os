// O designer e o gerador usam o mesmo HTML para os controles Standard.
export const standardParts = [
  {tag:'textarea', title:'Texto multilinha', prefix:'memo'},
  {tag:'select', title:'Lista de opções', prefix:'listaOpcoes'},
  {tag:'ui-favorite', title:'Favorito', prefix:'favorito'},
  {tag:'ui-checkbox', title:'Caixa de seleção', prefix:'selecao'},
  {tag:'ui-grid', title:'Grade de dados', prefix:'grade'},
  {tag:'ui-panel', title:'Painel', prefix:'painel'},
  {tag:'ui-tree', title:'Árvore', prefix:'arvore'}
];
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function standardHTML(node){
  const id=escape(node.name),title=escape(node.title);
  switch(node.tag){
    case 'textarea':return `<textarea id="${id}" aria-label="${title}" placeholder="${title}"></textarea>`;
    case 'select':return `<select class="paje-select" id="${id}" aria-label="${title}">${(node.options||[node.title]).map(option=>'<option>'+escape(option)+'</option>').join('')}</select>`;
    case 'ui-favorite':return `<label class="paje-favorite-field"><input class="paje-favorite-input" id="${id}" type="checkbox" aria-label="${title}"><span class="paje-icon-button paje-favorite" aria-hidden="true"></span></label>`;
    case 'ui-checkbox':return `<label><input type="checkbox" id="${id}"> ${title}</label>`;
    case 'ui-grid':return `<table id="${id}"><caption>${title}</caption><thead><tr><th scope="col">Valor</th></tr></thead><tbody></tbody></table>`;
    case 'ui-panel':return `<fieldset id="${id}"><legend>${title}</legend></fieldset>`;
    case 'ui-tree':return `<details id="${id}"><summary>${title}</summary><ul></ul></details>`;
    default:return '';
  }
}
