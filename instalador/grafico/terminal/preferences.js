const TerminalPreferences = (() => {
  const byId = id => document.getElementById(id);
  const dialog = byId('prefs');
  const error = byId('prefs-error');
  const t = key => TerminalI18n.t(key);
  let shellDirty=false;
  let send, editor, selected = 'exports', ready = false, advancedDirty = false, formatting = false;

  function message(text) {
    error.textContent = text;
    error.hidden = !text;
  }
  function row(kind, name = '', value = '') {
    const item = document.createElement('li');
    const field = (label, initial) => {
      const node = document.createElement('input');
      node.className = 'paje-input';
      node.placeholder = label;
      node.setAttribute('aria-label', label);
      node.value = initial;
      item.append(node);
      return node;
    };
    const action = (label, symbol, callback) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'paje-btn paje-btn-ghost paje-btn-sm';
      button.title = label;
      button.setAttribute('aria-label',label);
      button.textContent = symbol;
      button.onclick = () => {callback();shellDirty=true;};
      item.append(button);
    };
    const first = field(kind === 'paths' ? t('Diretório') : t('Nome'), name);
    if (kind !== 'paths') field(kind === 'exports' ? t('Valor') : t('Comando'), value);
    else {
      action(t('Mover para cima'),'↑',() => item.previousElementSibling?.before(item));
      action(t('Mover para baixo'),'↓',() => item.nextElementSibling?.after(item));
    }
    action(t('Remover'),'×',() => item.remove());
    byId(kind+'-list').append(item);
    return first;
  }
  function fields(kind) {
    const pairs = Array.from(byId(kind+'-list').children, item => Array.from(item.querySelectorAll('input'), input => input.value));
    if (kind === 'paths') return pairs.map(([path]) => path);
    const names = pairs.map(([name]) => name);
    if (new Set(names).size !== names.length) throw Error(t('Há nomes repetidos na lista.'));
    return Object.fromEntries(pairs);
  }
  function load(settings) {
    for (const kind of ['exports','aliases','paths']) {
      byId(kind+'-list').replaceChildren();
      if (kind === 'paths') settings.paths.forEach(path => row(kind,path));
      else Object.entries(settings[kind]).forEach(([key,value]) => row(kind,key,value));
    }
  }
  function advancedText() {
    const lines = Object.entries(fields('exports')).map(([key,value]) => 'export '+key+'="'+value+'"');
    const paths = fields('paths');
    if (paths.length) lines.push('export PATH="'+[...paths,'$PATH'].join(':')+'"');
    return lines.join('\n');
  }
  function select(kind) {
    if (!ready) return;
    if (advancedDirty && (kind === 'exports' || kind === 'paths')) {
      message(t('Salve a edição avançada ou cancele para voltar ao formulário.')); return;
    }
    selected = kind;
    for (const tab of byId('prefs-tabs').children) {
      const active = tab.id === 'tab-'+kind;
      tab.tabIndex = active ? 0 : -1;
      tab.setAttribute('aria-selected',String(active));
      byId(tab.getAttribute('aria-controls')).hidden = !active;
    }
    if (kind === 'advanced') require(['vs/editor/editor.main'], () => {
      if (!dialog.open || selected !== 'advanced') return;
      if (!editor) {
        editor = monaco.editor.create(byId('advanced-editor'), {language:'shell',theme:'paje-terminal',automaticLayout:true,
          fontFamily:getComputedStyle(document.documentElement).getPropertyValue('--paje-font-mono'),minimap:{enabled:false},scrollBeyondLastLine:false});
        editor.onDidChangeModelContent(() => { if (!formatting) {advancedDirty = true;shellDirty=true;} });
      }
      if (!advancedDirty) {
        try { formatting=true;editor.setValue(advancedText()); } catch(e) { message(e.message); } finally { formatting=false; }
      }
      editor.layout();editor.focus();
    });
  }
  function receive(data) {
    if (!['settings','settings:error'].includes(data.type)) return false;
    if (!dialog.open) return true;
    byId('prefs-save').disabled = false;
    if (data.type === 'settings:error') { message(data.message); return true; }
    if (data.saved) { TerminalI18n.setOverride(byId('terminal-language').value);dialog.close();return true; }
    load(data.settings); ready=true;advancedDirty=false;byId('prefs-fields').disabled=false;select('exports');
    return true;
  }
  function init(sender) {
    send=sender;
    byId('prefs-open').onclick=() => {
      ready=false;shellDirty=false;advancedDirty=false;byId('terminal-language').value=TerminalI18n.override;message('');byId('prefs-fields').disabled=true;byId('prefs-save').disabled=false;
      parent.postMessage({type:"paje:terminal-minimo",program:"terminal",width:760,height:500},"http://127.0.0.1:8000");
      dialog.showModal();send({type:'settings:get'});
    };
    for (const button of dialog.querySelectorAll('[data-close]')) button.onclick=() => dialog.close();
    for (const button of dialog.querySelectorAll('[data-add]')) button.onclick=() => {shellDirty=true;row(button.dataset.add).focus();};
    for (const tab of byId('prefs-tabs').children) {
      tab.onclick=() => select(tab.id.slice(4));
      tab.onkeydown=e => {
        if (!['ArrowRight','ArrowLeft'].includes(e.key)) return;
        const tabs=[...tab.parentElement.children];
        const next=tabs[(tabs.indexOf(tab)+(e.key==='ArrowRight'?1:tabs.length-1))%tabs.length];
        e.preventDefault();next.click();next.focus();
      };
    }
    byId('prefs-fields').addEventListener('input',()=>{shellDirty=true;});
    byId('prefs-form').onsubmit=e => {
      e.preventDefault();
      if (!shellDirty) {TerminalI18n.setOverride(byId('terminal-language').value);dialog.close();return;}
      if(!ready) return;
      try {
        const aliases=fields('aliases');
        const body=advancedDirty ? {advanced:editor.getValue(),aliases} : {settings:{exports:fields('exports'),aliases,paths:fields('paths')}};
        message('');byId('prefs-save').disabled=true;send({type:'settings:save',...body});
      } catch(e) {message(e.message);}
    };
  }
  return {init,receive};
})();
