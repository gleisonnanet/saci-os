let port;
const pending=new Map();
function channel(){
  if(port)return port;
  const pair=new MessageChannel();port=pair.port1;
  port.onmessage=({data})=>{const req=pending.get(data.id);if(!req)return;pending.delete(data.id);data.error?req.reject(Error(data.error)):req.resolve(data.value);};
  parent.postMessage({type:'studio:musica'},'*',[pair.port2]);return port;
}
export async function request(route,params={},method='GET',body){
  if(location.href==='about:srcdoc'){
    const id=crypto.randomUUID();
    return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject});channel().postMessage({id,route,params,method,body});});
  }
  const url='/musica/'+route+'?'+new URLSearchParams(params);
  const res=await fetch(url,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
  if(!res.ok)throw Error('Biblioteca · HTTP '+res.status);
  if(route==='audio')return {chunk:await res.arrayBuffer(),size:Number(res.headers.get('X-Media-Length')),mime:res.headers.get('X-Media-Type')};
  return res.json();
}
