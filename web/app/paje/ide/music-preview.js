import {appOrigin} from '/paje-ui/js/core/TriboOrigin.js';
// A prévia opaca recebe acesso somente às operações da biblioteca musical.
export function connectMusicPreview(event,frame,bridge){
  if(event.source!==frame.contentWindow||event.data?.type!=='studio:musica'||!event.ports[0])return;
  const port=event.ports[0];
  port.onmessage=async({data})=>{
    const {id,method,params={},route,body}=data;
    try{
      if(!['GET','POST','PUT','DELETE'].includes(method))throw Error('Método inválido');
      let value;
      if(method!=='GET'){
        if(!/^playlists(?:\/\d+)?$/.test(route))throw Error('Operação indisponível');
        const pair=new MessageChannel();
        value=await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>{pair.port1.close();reject(Error('A biblioteca não respondeu.'));},15000);
          pair.port1.onmessage=({data})=>{clearTimeout(timer);pair.port1.close();data.error?reject(Error(data.error)):resolve(data.value);};
          bridge.contentWindow.postMessage({type:'studio:playlist',route,method,body},appOrigin(),[pair.port2]);
        });
      }else{
        if(!['audio','faixas','detalhes','playlists'].includes(route))throw Error('Consulta inválida');
        const response=await fetch('/api/apps/saci/musica/'+route+'?'+new URLSearchParams(params));
        if(!response.ok){const problem=await response.json().catch(()=>({}));throw Error(problem.detail||'Biblioteca · HTTP '+response.status);}
        value=route==='audio'?{chunk:await response.arrayBuffer(),mime:response.headers.get('X-Media-Type'),size:Number(response.headers.get('X-Media-Length'))}:await response.json();
      }
      port.postMessage({id,value},value?.chunk?[value.chunk]:[]);
    }catch(error){port.postMessage({id,error:error.message});}
  };
}
