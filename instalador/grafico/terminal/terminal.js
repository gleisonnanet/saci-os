// Terminal contínuo do Pajé.
// O shell desenha o prompt colorido (profile.sh) e termina cada prompt com a
// marca OSC 133;B. Ao recebê-la, o editor Monaco é posto exatamente sobre a
// célula do cursor, na mesma linha do histórico. Enter envia a linha ao PTY e
// devolve o teclado ao xterm, que segue recebendo programas interativos.
const el = id => document.getElementById(id);
const root = document.documentElement;
const tokenValue = key => getComputedStyle(root).getPropertyValue('--paje-'+key).trim();
const color = name => tokenValue('color-'+name);
const fontSize = () => parseFloat(getComputedStyle(el('screen')).fontSize);
const LINE_HEIGHT = 1.2;
const chromeKeys = {assistant:'Assistente',prefs:'Preferências do shell',clock:'Data e hora',status:'Status do terminal',reconnect:'Reconectar à sessão',home:'Início',outside:'Fora do Git',connecting:'Conectando…',disconnected:'Sessão desconectada',invalid:'Nome de sessão inválido.'};
const chromeText = key => TerminalI18n.t(chromeKeys[key]);
let lastStatus = null;
let connectionState = 'connecting';
function renderConnection() {
  if (connectionState === 'online') {
    el('state').textContent = lastStatus?.persistent ? 'sh · tmux' : 'sh';
  } else el('state').textContent = chromeText(connectionState);
  if (lastStatus) el('branch').textContent = (lastStatus.cwd===lastStatus.home ? '⌂ '+chromeText('home')+' · ' : '')+(lastStatus.branch ? 'Git · '+lastStatus.branch : chromeText('outside'));
}
function localizeChrome(language) { TerminalI18n.global(language); }
window.addEventListener('terminal:locale-change',()=>{tick();renderConnection();renderTabs();});

const firstTheme = root.dataset.theme || 'dark';
const term = new Terminal({theme:{background:color('bg'),foreground:color('text'),cursor:color('primary'),...ansi(firstTheme)},minimumContrastRatio:4.5,cursorBlink:true, cursorStyle:'block', lineHeight:LINE_HEIGHT, letterSpacing:0,
  fontFamily:tokenValue('font-mono'), fontSize:fontSize(), scrollback:5000});
const fit = new FitAddon.FitAddon();
term.loadAddon(fit);

// Cores ANSI derivadas só dos tokens do tema ativo (ver legenda em profile.sh).
function ansi(theme) {
  return {
    // Preto = --paje-color-secondary, o mesmo par texto/fundo dos botões primários.
    black:color('secondary'), brightBlack:color('text-muted'),
    red:color('danger'), brightRed:color('danger'),
    green:color('success'), brightGreen:color('success'),
    yellow:color('accent'), brightYellow:color('warning'),
    blue:color('info'), brightBlue:color('info'),
    magenta:color('muted-orange'), brightMagenta:color('primary'),
    cyan:color('info'), brightCyan:color('info'),
    white:color('text-muted'), brightWhite:color('text'),
  };
}
const hex = value => value.replace('#','');
function applyTheme(theme) {
  theme = ['light','high-contrast'].includes(theme) ? theme : 'dark';
  root.dataset.theme = theme;
  term.options.minimumContrastRatio = theme === 'high-contrast' ? 7 : 4.5;
  try { localStorage.setItem('terminal.theme',theme); } catch {}
  term.options.fontFamily = tokenValue('font-mono');
  term.options.fontSize = fontSize();
  term.options.theme = {background:color('bg'), foreground:color('text'), cursor:color('primary'),
    cursorAccent:color('bg'), selectionBackground:color('surface-hover'), ...ansi(theme)};
  if (window.monaco?.editor) {
    monaco.editor.defineTheme('paje-terminal', {
      base:theme==='light'?'vs':theme==='high-contrast'?'hc-black':'vs-dark', inherit:true,
      rules:[
        {token:'', foreground:hex(color('text'))},
        {token:'keyword', foreground:hex(color('primary'))},
        {token:'string', foreground:hex(color('success'))},
        {token:'comment', foreground:hex(color('text-muted'))},
        {token:'number', foreground:hex(color('accent'))},
        {token:'variable', foreground:hex(color('info'))},
        {token:'attribute.name', foreground:hex(color('accent'))},
        {token:'delimiter', foreground:hex(color('text-muted'))},
      ],
      colors:{'editor.background':color('bg'), 'editor.foreground':color('text'),
        'editorCursor.foreground':color('primary'), 'editorCursor.background':color('bg'),
        'editor.selectionBackground':color('surface-hover'), 'editor.lineHighlightBackground':color('bg'),
        'editorWidget.background':color('surface'), 'editorWidget.border':color('border'),
        'editorSuggestWidget.background':color('surface'), 'editorSuggestWidget.border':color('border'),
        'editorSuggestWidget.foreground':color('text'), 'editorSuggestWidget.selectedBackground':color('surface-hover'),
        'editorSuggestWidget.highlightForeground':color('primary'), 'focusBorder':color('bg')},
    });
    monaco.editor.setTheme('paje-terminal');
  }
  resize();
}

term.open(el('screen'));
let ws, token, editor;
const histories = new Map();
let history = [];
let position = 0;
let atPrompt = false;   // o shell aguarda um comando e o editor está sobre o cursor
let typeahead = '';     // teclas digitadas no xterm desde o último Enter
let lineHeightPx = 0;

function send(message) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
}
function resize() {
  fit.fit();
  send({type:'resize', cols:term.cols, rows:term.rows});
  place();
}
new ResizeObserver(resize).observe(el('screen'));

// Geometria da grade do xterm em relação a <main>.
function cell() {
  const grid = el('screen').querySelector('.xterm-screen');
  if (!grid || !term.cols || !term.rows) return null;
  const box = grid.getBoundingClientRect(), base = el('screen').getBoundingClientRect();
  return {w:box.width/term.cols, h:box.height/term.rows, x:box.left-base.left, y:box.top-base.top};
}
function place() {
  const host = el('editor');
  if (!editor || !atPrompt) { host.hidden = true; return; }
  const c = cell();
  if (!c) return;
  const buffer = term.buffer.active;
  const row = buffer.cursorY + buffer.baseY - buffer.viewportY;
  const col = Math.min(buffer.cursorX, term.cols - 1);
  const lines = Math.max(1, Math.min(editor.getModel().getLineCount(), term.rows - Math.max(0,row)));
  const width = Math.max(4, term.cols - col) * c.w, height = lines * c.h;
  host.hidden = false;
  Object.assign(host.style, {left:c.x+col*c.w+'px', top:c.y+row*c.h+'px', width:width+'px', height:height+'px',
    visibility:row < 0 || row >= term.rows ? 'hidden' : ''});
  if (Math.abs(lineHeightPx - c.h) > .01) {
    lineHeightPx = c.h;
    editor.updateOptions({lineHeight:c.h, fontSize:fontSize(), fontFamily:tokenValue('font-mono')});
  }
  editor.layout({width, height});
}
const focusIsHere = () => document.activeElement === document.body || el('screen').contains(document.activeElement);
function enterPrompt() {
  atPrompt = true;
  if (editor && drafts.has(active)) {editor.setValue(drafts.get(active));drafts.delete(active);}
  requestAnimationFrame(() => {
    place();
    if (editor && atPrompt && focusIsHere()) { term.scrollToBottom(); editor.focus(); }
  });
}
// Devolve o teclado ao xterm (programas interativos, completação do shell).
function leavePrompt() {
  atPrompt = false;
  typeahead = '';
  if (editor) { editor.setValue(''); position = history.length; }
  place();
  term.focus();
}

term.parser.registerOscHandler(133, data => {
  if (data === 'B' || data.startsWith('B;')) {
    const pending = typeahead;
    typeahead = '';
    // Se houve digitação antecipada no xterm, o shell já a tem no buffer de
    // linha; o editor ficaria por cima dela. Nesse caso o xterm segue ativo.
    if (!pending) enterPrompt();
  }
  return true;
});
term.onData(data => {
  if (atPrompt && editor) {
    // Com o editor ativo, o xterm só gera dados pela roda do mouse (setas no
    // buffer alternativo do tmux). Não deixar isso mexer na linha do shell.
    if (/^(\x1b[[O][AB])+$/.test(data)) return;
    leavePrompt();
  }
  send({type:'input', data});
  const cut = Math.max(data.lastIndexOf('\r'), data.lastIndexOf('\x03'), data.lastIndexOf('\x04'));
  typeahead = cut >= 0 ? data.slice(cut+1) : typeahead + data;
});
for (const event of ['onCursorMove','onScroll','onResize','onRender']) term[event](() => { if (atPrompt) place(); });
term.textarea?.addEventListener('focus', () => { if (atPrompt && editor && !term.hasSelection()) editor.focus(); });
el('screen').addEventListener('mouseup', () => { if (atPrompt && editor && !term.hasSelection()) editor.focus(); });

const projectContext=new URLSearchParams(location.search).get('project');
const tabStorage=projectContext?'terminal.project.'+projectContext:'terminal';
const codeFolders = new Map(JSON.parse(localStorage.getItem(tabStorage+'.folders') || '[]'));
const sessions = new Set(JSON.parse(localStorage.getItem(tabStorage+'.sessions') || '["principal"]'));
let active = localStorage.getItem(tabStorage+'.active') || 'principal';
if (!sessions.has(active)) active = sessions.values().next().value || 'principal';
sessions.add(active);
let pending = false;
const drafts = new Map();

function renderTabs() {
  el('tabs').replaceChildren(...Array.from(sessions, name => {
    const tab = document.createElement('div');
    tab.className = 'terminal-tab paje-tab';
    tab.dataset.active = String(name === active);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'terminal-tab-label paje-tab-label';
    button.textContent = name;
    button.setAttribute('aria-current', String(name === active));
    button.onclick = () => connect(name);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'terminal-tab-close paje-tab-close';
    close.textContent = '×';
    close.setAttribute('aria-label', TerminalI18n.t('Fechar aba') + ' ' + name);
    close.title = TerminalI18n.t('Fechar aba (a sessão tmux permanece)');
    close.onclick = () => {
      codeFolders.delete(name);
      sessions.delete(name);
      drafts.delete(name);
      if (!sessions.size) sessions.add('principal');
      if (name === active) connect(sessions.values().next().value, true);
      else {saveTabs();renderTabs();}
    };
    tab.append(button, close);
    if (name === active && pending) tab.dataset.pending = 'true';
    return tab;
  }));
}
function saveTabs() {
  localStorage.setItem(tabStorage+'.folders',JSON.stringify([...codeFolders]));
  localStorage.setItem(tabStorage+'.sessions', JSON.stringify([...sessions]));
  localStorage.setItem(tabStorage+'.active', active);
}
function connect(name = active, force = false, retry = true) {
  if (!/^[a-zA-Z0-9_-]{1,32}$/.test(name)) {
    connectionState='invalid';renderConnection();
    return;
  }
  if (!force && name === active && ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    term.focus();return;
  }
  if (atPrompt && editor) drafts.set(active, editor.getValue());
  const previous = ws;
  ws = undefined;
  previous?.close();
  active = name;
  sessions.add(name);
  saveTabs();
  history = histories.get(name) || [];
  histories.set(name, history);
  position = history.length;
  pending = true;
  renderTabs();
  atPrompt = false;
  typeahead = '';
  editor?.setValue('');
  place();
  term.reset();
  term.clear();
  term.focus();
  el('branch').hidden = true;
  el('state').className = '';
  connectionState='connecting';lastStatus=null;renderConnection();
  if (!token) return;
  const params = new URLSearchParams();
  if (codeFolders.has(name)) params.set('folder',codeFolders.get(name));
  else if (projectContext) params.set('project',projectContext);
  const socket = new WebSocket('ws://'+location.host+'/terminal-ws/'+encodeURIComponent(name)+(params.size?'?'+params:''));
  ws = socket;
  socket.binaryType = 'arraybuffer';
  socket.onopen = () => {
    if (ws !== socket) {socket.close();return;}
    socket.send(JSON.stringify({token}));
    resize();
  };
  if (retry) setTimeout(() => {
    if (ws === socket && pending) connect(name, true, false);
  }, 3500);
  socket.onmessage = e => {
    if (ws !== socket) return;
    if (typeof e.data !== 'string') {
      if (pending) {pending=false;renderTabs();}
      term.write(new Uint8Array(e.data));return;
    }
    const data = JSON.parse(e.data);
    if (TerminalPreferences.receive(data)) return;
    pending = false;renderTabs();
    el('branch').hidden = false;
    lastStatus=data;
    el('branch').title = data.cwd || '';
    el('state').className = 'online';
    connectionState='online';renderConnection();
  };
  socket.onclose = () => {
    if (ws !== socket) return;
    pending = false;renderTabs();
    el('state').className = '';
    connectionState='disconnected';renderConnection();
    atPrompt = false;
    place();
  };
}
renderTabs();

function copy(text) {
  navigator.clipboard?.writeText(text).catch(() => {});
}
function execute() {
  if (ws?.readyState !== WebSocket.OPEN) return;
  const text = editor.getValue();
  send({type:'input', data:text.replace(/\r?\n/g,'\r')+'\r'});
  if (text.trim() && history[history.length-1] !== text) history.push(text);
  leavePrompt();
}
// Entrega o texto ao shell sem Enter e passa a digitar direto no xterm.
function handOff(suffix = '') {
  const text = editor.getValue().replace(/\r?\n/g,' ');
  send({type:'input', data:text+suffix});
  leavePrompt();
}

require.config({paths:{vs:'vendor/vs'}});
require(['vs/editor/editor.main'], () => {
  const m = monaco;
  applyTheme(root.dataset.theme);
  editor = m.editor.create(el('editor'), {
    value:'', language:'shell', theme:'paje-terminal', ariaLabel:TerminalI18n.t('Comando do terminal'),
    fontFamily:tokenValue('font-mono'), fontSize:fontSize(), letterSpacing:0, fontLigatures:false,
    lineNumbers:'off', lineNumbersMinChars:0, glyphMargin:false, folding:false, lineDecorationsWidth:0,
    minimap:{enabled:false}, scrollbar:{vertical:'hidden', horizontal:'hidden', handleMouseWheel:false, useShadows:false},
    overviewRulerLanes:0, overviewRulerBorder:false, hideCursorInOverviewRuler:true, scrollBeyondLastLine:false,
    renderLineHighlight:'none', occurrencesHighlight:'off', selectionHighlight:false, matchBrackets:'never',
    guides:{indentation:false}, stickyScroll:{enabled:false}, wordWrap:'off', wordBasedSuggestions:'off', quickSuggestions:false, suggestOnTriggerCharacters:false, acceptSuggestionOnEnter:'off',
    cursorStyle:'block', cursorBlinking:'blink', padding:{top:0, bottom:0},
    fixedOverflowWidgets:true, automaticLayout:false, contextmenu:false,
  });
  const free = '!suggestWidgetVisible';
  editor.addCommand(m.KeyCode.Enter, execute);
  editor.addCommand(m.KeyCode.Tab, () => handOff('\t'), free+' && !inlineSuggestionVisible');
  editor.addCommand(m.KeyCode.Escape, () => handOff(), free);
  editor.addCommand(m.KeyMod.CtrlCmd|m.KeyCode.KeyL, () => send({type:'input', data:'\x0c'}));
  editor.addCommand(m.KeyMod.CtrlCmd|m.KeyCode.KeyD, () => { if (!editor.getValue()) { send({type:'input', data:'\x04'}); leavePrompt(); } });
  editor.addCommand(m.KeyMod.CtrlCmd|m.KeyCode.KeyC, () => {
    if (!editor.getSelection().isEmpty()) { editor.trigger('teclado','editor.action.clipboardCopyAction',null); return; }
    if (term.hasSelection()) { copy(term.getSelection()); term.clearSelection(); return; }
    handOff('\x03');   // a linha abandonada fica visível no histórico, como em um terminal comum
  });
  for (const [key,delta] of [[m.KeyCode.UpArrow,-1],[m.KeyCode.DownArrow,1]]) {
    editor.addCommand(key, () => {
      position = Math.max(0, Math.min(history.length, position+delta));
      editor.setValue(history[position]||'');
      const model = editor.getModel(), last = model.getLineCount();
      editor.setPosition({lineNumber:last, column:model.getLineMaxColumn(last)});
    }, free);
  }
  m.languages.registerInlineCompletionsProvider('shell', {
    provideInlineCompletions(model, at) {
      const prefix = model.getLineContent(at.lineNumber);
      if (model !== editor.getModel() || !prefix.trim() || at.column !== prefix.length+1) return {items:[]};
      const match = history.slice().reverse().find(cmd => cmd.startsWith(prefix) && cmd !== prefix);
      return {items:match ? [{insertText:match,range:new m.Range(at.lineNumber,1,at.lineNumber,at.column)}] : []};
    },
    freeInlineCompletions() {}
  });
  editor.onDidChangeModelContent(() => { term.scrollToBottom(); place(); });
  m.languages.registerCompletionItemProvider('shell', {provideCompletionItems(model, at) {
    const word = model.getWordUntilPosition(at);
    return {suggestions:[...new Set([...history.slice(-60).reverse(),'ls -lah','git status','git diff','git log','docker ps','docker compose ps','sudo','fc -l','man','pwd','cd','tmux list-sessions'])].map(label => ({label, insertText:label,
      kind:m.languages.CompletionItemKind.Snippet, range:new m.Range(at.lineNumber,word.startColumn,at.lineNumber,word.endColumn)}))};
  }});
  if (atPrompt) enterPrompt();
});

function tick() { el('clock').textContent = new Intl.DateTimeFormat(TerminalI18n.locale(),{dateStyle:'short',timeStyle:'medium'}).format(new Date()); }
tick();setInterval(tick,1000);
TerminalPreferences.init(message => {
  if (ws?.readyState !== WebSocket.OPEN) {
    TerminalPreferences.receive({type:'settings:error',message:TerminalI18n.t('Reconecte a sessão para editar as preferências.')});return;
  }
  send(message);
});
el('state').onclick = () => connect(active, true);
el('add').onclick = () => { el('new').hidden = !el('new').hidden; if (!el('new').hidden) el('name').focus(); };
el('new').onsubmit = e => { e.preventDefault(); connect(el('name').value.trim()); el('new').hidden = true; el('name').value = ''; };
window.addEventListener('message', e => {
  if (e.source !== parent || e.origin !== 'http://127.0.0.1:8000') return;
  if (e.data?.type==='tribo:folder' && !projectContext && typeof e.data.path==='string') {
    const name='code-'+crypto.randomUUID().slice(0,8);
    codeFolders.set(name,e.data.path);
    connect(name);
    e.ports[0]?.postMessage({opened:true});
    return;
  }
  if (e.data?.type==='paje:locale') {TerminalI18n.global(e.data.locale,e.data.override);return;}
  if (['paje:autorizar','paje:tema'].includes(e.data?.type)) {if(['dark','light','high-contrast'].includes(e.data.theme))applyTheme(e.data.theme);if(e.data.lang) localizeChrome(e.data.lang);}
  if (e.data?.type === 'paje:autorizar' && !token) { token = e.data.token; connect(); }
});
applyTheme(firstTheme);
// A JetBrains Mono local (fonts/font.css) carrega com font-display: swap.
// Trocar a família força o xterm e o Monaco a medirem de novo a célula.
document.fonts?.ready.then(() => {
  term.options.fontFamily = 'monospace';
  lineHeightPx = 0;
  applyTheme(root.dataset.theme);
  window.monaco?.editor.remeasureFonts();
});
function requestSession() {
  if (token) return;
  parent.postMessage({type:'paje:locale-request'}, 'http://127.0.0.1:8000');
  parent.postMessage({type:'paje:pedir-sessao', program:'terminal'}, 'http://127.0.0.1:8000');
  setTimeout(requestSession, 750);
}
requestSession();
if(!projectContext)parent.postMessage({type:'tribo:files-ready'},'http://127.0.0.1:8000');

// O widget pode ser montado na IDE com outro provedor de contexto e de seleção.
const assistant = new TerminalAssistant(el('assistant-panel'), {
  getContext() {
    const buffer=term.buffer.active;
    return Array.from({length:buffer.length},(_,i)=>buffer.getLine(i)?.translateToString(true)||'').join('\n');
  },
  onSelect(command) {
    if (atPrompt && editor) {
      editor.setValue(command);
      editor.setPosition({lineNumber:1,column:command.length+1});
      term.scrollToBottom();place();editor.focus();
    } else {
      term.paste(command);term.focus();
    }
  }
});
el('assistant-toggle').onclick=()=>{
  const panel=el('assistant-panel');
  panel.hidden=!panel.hidden;
  el('assistant-toggle').setAttribute('aria-expanded',String(!panel.hidden));
  resize();
};

// The desktop can expose the same terminal controls in its contextual menu.
window.addEventListener('message',event=>{
  if(event.source!==parent||event.origin!=='http://127.0.0.1:8000'||event.data?.type!=='paje:menu-action')return;
  const controls={'new-session':'add','assistant':'assistant-toggle','preferences':'prefs-open'};
  if(Object.hasOwn(controls,event.data.action))document.getElementById(controls[event.data.action])?.click();
});

// Global launcher shortcut, delegated only to the registered shell.
window.addEventListener('keydown',event=>{
 if(parent!==window&&(event.ctrlKey||event.metaKey)&&event.code==='Space'){
   event.preventDefault();event.stopPropagation();parent.postMessage({type:'paje:search-toggle'},'http://127.0.0.1:8000');
 }
},true);
