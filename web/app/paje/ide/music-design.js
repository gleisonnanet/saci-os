export const musicParts=[
  {tag:'music-library',prefix:'biblioteca',title:'Biblioteca e playlists'},
  {tag:'music-tracks',prefix:'faixas',title:'Álbuns e faixas'},
  {tag:'music-player',prefix:'player',title:'Transporte de áudio'},
  {tag:'ffmpeg-source',prefix:'midia',title:'FFmpeg · Biblioteca local'},
  {tag:'playlist-crud',prefix:'playlists',title:'CRUD de playlists'}
].map(p=>({...p,source:'Music'}));

export function beethovenForm(){
  const wide=[[1,1,3],[4,1,9],[1,10,12]],small=[[1,1,4],[1,2,4],[1,10,4]];
  const rect=([x,y,w])=>({x,y,w});
  return musicParts.map((p,i)=>({...p,name:p.prefix+'1',id:crypto.randomUUID(),wide:rect(wide[i]||[1,1,1]),small:rect(small[i]||[1,1,1])}));
}
export function musicInspector(node,all,panel,changed){
  const targets={'music-library':'playlist-crud','music-tracks':'ffmpeg-source','music-player':'ffmpeg-source'};
  if(!targets[node?.tag])return;
  const select=document.createElement('select'),label=document.createElement('label');
  label.textContent='Fonte de dados';select.add(new Option('Automática',''));
  for(const target of all.filter(n=>n.tag===targets[node.tag]))select.add(new Option(target.name,target.id));
  select.value=node.provider||'';select.onchange=()=>{node.provider=select.value;changed();};label.append(select);panel.append(label);
}
