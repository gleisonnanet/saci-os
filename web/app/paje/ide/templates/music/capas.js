export function artwork(t){
  const tile=document.createElement('span');tile.className='cover';
  if(t?.cover){const img=document.createElement('img');img.src=t.cover;img.alt='';tile.append(img);}
  else{
    const label=t?.album||t?.title||'Beethoven';
    let hash=0;for(const ch of label)hash=(hash*31+ch.codePointAt(0))>>>0;
    tile.style.setProperty('--h',String(hash%360));tile.textContent=label.slice(0,1).toUpperCase();
  }
  return tile;
}
