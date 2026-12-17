(async()=>{
  const params=new URLSearchParams(location.hash.slice(1));
  history.replaceState(null,'',location.pathname);
  const next=new URL(params.get('next'),location.origin);
  if(next.origin!==location.origin||next.pathname!=='/desktop/')return;
  const result=await fetch('/api/session/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential:params.get('grant')})});
  location.replace(result.ok?next.href:'/desktop/');
})();
