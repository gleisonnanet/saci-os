// Keep the menu inside the kiosk document. The native select retains its value,
// form association and change handlers, including dynamically created fields.
let active = null;
const list = document.createElement('div');
list.id = 'studio-select-options';
list.setAttribute('role', 'listbox');
list.hidden = true;
document.body.append(list);

const eligible = target => target instanceof HTMLSelectElement &&
  !target.disabled && !target.multiple && target.size <= 1;

function close(restore = false) {
  if (!active) return;
  const select = active;
  active = null;
  select.setAttribute('aria-expanded', 'false');
  select.removeAttribute('aria-controls');
  list.hidden = true;
  if (restore && select.isConnected) select.focus({preventScroll:true});
}

function open(select) {
  close();
  active = select;
  select.setAttribute('aria-expanded','true');
  select.setAttribute('aria-controls',list.id);
  list.setAttribute('aria-label',select.getAttribute('aria-label') || select.labels?.[0]?.innerText || 'Opções');
  list.replaceChildren();
  for (const option of select.options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('role','option');
    button.setAttribute('aria-selected',String(option.selected));
    button.textContent = option.label;
    button.disabled = option.disabled || option.parentElement.disabled;
    button.onclick = () => {
      const changed = select.selectedIndex !== option.index;
      select.selectedIndex = option.index;
      close(true);
      if (changed) {
        select.dispatchEvent(new Event('input',{bubbles:true}));
        select.dispatchEvent(new Event('change',{bubbles:true}));
      }
    };
    list.append(button);
  }
  list.hidden = false;
  const rect = select.getBoundingClientRect();
  const below = innerHeight - rect.bottom - 6;
  const above = rect.top - 6;
  const upwards = below < Math.min(list.scrollHeight + 4, 220) && above > below;
  list.style.minWidth = Math.min(rect.width,innerWidth-12)+'px';
  list.style.maxHeight = Math.max(32,upwards?above:below)+'px';
  list.style.left = Math.max(6,Math.min(rect.left,innerWidth-list.offsetWidth-6))+'px';
  list.style.top = (upwards ? rect.top-list.offsetHeight-2 : rect.bottom+2)+'px';
  const item=list.querySelector('[aria-selected=true]:enabled') || list.querySelector(':enabled');
  item?.focus({preventScroll:true});
  item?.scrollIntoView({block:'nearest'});
}

document.addEventListener('mousedown', e => {
  if (eligible(e.target) && e.button===0) e.preventDefault();
},true);
document.addEventListener('click', e => {
  if (eligible(e.target)) {
    e.preventDefault();
    if (active===e.target) close(true); else open(e.target);
  } else if (!list.contains(e.target)) close();
},true);
document.addEventListener('keydown', e => {
  if (eligible(e.target) && ['Enter',' ','F4'].includes(e.key) || eligible(e.target) && e.altKey && e.key==='ArrowDown') {
    e.preventDefault();open(e.target);return;
  }
  if (!active) return;
  if (e.key==='Escape'||e.key==='Tab'){close(true);if(e.key==='Escape')e.preventDefault();return;}
  const options=[...list.querySelectorAll('button:enabled')],i=options.indexOf(document.activeElement);
  const target={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:options.length-1}[e.key];
  if(target!==undefined){e.preventDefault();options[Math.max(0,Math.min(options.length-1,target))]?.focus();}
  else if(e.key.length===1 && e.key!==' '){options.slice(i+1).concat(options.slice(0,i+1)).find(b=>b.textContent.toLocaleLowerCase().startsWith(e.key.toLocaleLowerCase()))?.focus();}
});
window.addEventListener('resize',()=>close());
document.addEventListener('scroll',e=>{if(active&&!list.contains(e.target))close();},true);
