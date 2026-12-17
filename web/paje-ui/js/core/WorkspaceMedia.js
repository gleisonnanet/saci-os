const shell=location.protocol==='https:'?'https://'+location.hostname+':8445':'http://127.0.0.1:8000';
export function acceptFiles(types,open,fail){
  if(window===parent)return;
  window.addEventListener('message',event=>{
    if(event.source!==parent||event.origin!==shell||event.data?.type!=='tribo:open-file')return;
    const {path,mime}=event.data;
    if(typeof path==='string'&&types.includes(mime))Promise.resolve(open(path,mime)).catch(fail);
  });
  parent.postMessage({type:'tribo:files-ready'},shell);
}
export function workspaceMedia(path){
  const url=new URL('/api/apps/service-workspace.files/media',location.href);
  if(location.protocol==='http:')url.port=location.port==='8766'?'8765':'8000';
  url.searchParams.set('path',path);
  return url.href;
}
