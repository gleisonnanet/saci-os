export const isService = node => ['data-connection','ffmpeg-source','playlist-crud','ui-toast','ui-confirm'].includes(node?.tag);

export const configureBindings = (panel,node,nodes,endpoints,changed) => {
  panel.replaceChildren();
  if(node?.tag!=='data-connection')return;
  const field = (key,title,options,initial='') => {
    const label=document.createElement('label'),text=document.createElement('span');
    label.className='property-row';text.textContent=title;
    const control=document.createElement(options?'select':'input');
    if(options){control.add(new Option('Selecionar…',''));for(const [value,name] of options)control.add(new Option(name,value));}
    control.value=node[key]??initial;
    control.onchange=()=>{node[key]=control.value;changed();configureBindings(panel,node,nodes,endpoints,changed);};
    label.append(text,control);panel.append(label);
  };
  field('endpoint','Endpoint',Object.entries(endpoints).map(([k,e])=>[k,e.method+' '+e.path]));
  const endpoint=endpoints[node.endpoint];
  if(!endpoint)return;
  const roles=[['button','Botão','button'],['input','Campo → '+endpoint.field,'input'],['toast','Retorno','ui-toast']];
  if(endpoint.method==='DELETE')roles.push(['dialog','Confirmação','ui-confirm']);
  for(const [key,title,tag] of roles)field(key,title,nodes.filter(n=>n.tag===tag).map(n=>[n.id,n.name]));
  field('messageField','Campo da resposta',null,'message');
  if(endpoint.method==='DELETE')field('question','Confirmação ({valor})',null,'Excluir {valor}?');
  const check=document.createElement('button');check.type='button';check.textContent='Verificar API ativa';
  check.onclick=async()=>{try{const res=await fetch('/openapi.json',{cache:'no-store'});const doc=await res.json();check.textContent=doc.paths?.[endpoint.path]?.[endpoint.method.toLowerCase()]?'Disponível nesta API':'Ausente nesta API';}catch{check.textContent='API indisponível';}};
  panel.append(check);
};
