const desktop='http://127.0.0.1:8000';
require.config({paths:{vs:'vendor/vs'}});
require(['vs/editor/editor.main'],()=>{
  const editor=monaco.editor.create(document.getElementById('editor'),{language:'json',theme:'vs-dark',automaticLayout:true,minimap:{enabled:false},fontSize:13});
  let setting=false;
  editor.onDidChangeModelContent(()=>{if(!setting)parent.postMessage({type:'studio:code',value:editor.getValue()},desktop)});
  window.addEventListener('message',e=>{
    if(e.source!==parent||e.origin!==desktop||e.data?.type!=='studio:model')return;
    setting=true;monaco.editor.setModelLanguage(editor.getModel(),["javascript","python"].includes(e.data.language)?e.data.language:"json");editor.setValue(e.data.value);setting=false;
    if(e.data.event){
      const lines=editor.getValue().split('\n');
      const start=lines.findIndex(s=>s.includes('// <componente '+e.data.componentId+'>'));
      const line=lines.findIndex((text,i)=>i>=start&&text.includes('addEventListener("'+e.data.event+'"'));
      if(line>=0){editor.setPosition({lineNumber:line+2,column:3});editor.revealLineInCenter(line+2);editor.focus();}
    }
  });
  parent.postMessage({type:'studio:editor-ready'},desktop);
});
