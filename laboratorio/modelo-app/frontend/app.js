const status=document.querySelector('[role=status]');
const id=location.pathname.match(/\/app\/([^/]+)\//)?.[1];
const api=new URL('/api/apps/'+encodeURIComponent(id)+'/api/exemplo',location.href);
api.port=location.port==='8766'?'8765':'8000';
try{
  const result=await fetch(api);
  const data=await result.json();
  if(!result.ok) throw Error(data.detail || 'Módulo indisponível.');
  status.textContent=data.mensagem;
}catch(error){
  status.textContent=error.message;
}
