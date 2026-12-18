(() => {
  if (window.TriboFiles) return
  const [open,cancel,empty,error,search] = ({
    en:['Open','Cancel','No matching files','Could not read Workspace','Search this folder'],
    es:['Abrir','Cancelar','Sin archivos','No se pudo leer Workspace','Buscar en esta carpeta']
  })[(document.documentElement.lang || navigator.language).slice(0,2)] ||
    ['Abrir','Cancelar','Nenhum arquivo encontrado','Não foi possível ler o Workspace','Buscar nesta pasta']

  const api = new URL(
    window.TriboOrigin
      ? window.TriboOrigin.apiUrl('/api/apps/service-workspace.files/seletor')
      : '/api/apps/service-workspace.files/seletor',
    location.href
  )

  async function pick({accept='',multiple=false,pathsOnly=false}={}) {
    const host=document.createElement('div')
    const ui=host.attachShadow({mode:'closed'})
    ui.innerHTML=`<style>
      dialog{color:var(--paje-color-text,#fff);background:var(--paje-color-surface,#222);border:1px solid var(--paje-color-border,#555);border-radius:var(--paje-radius-lg,14px);font:14px system-ui;width:min(590px,86vw);padding:16px}
      dialog::backdrop{background:#0009}
      nav,footer{display:flex;gap:6px;overflow:auto}
      footer{justify-content:flex-end}
      input,button{color:inherit;background:var(--paje-color-surface-elevated,#333);border:0;border-radius:7px;font:inherit;padding:9px 12px;white-space:nowrap}
      button{cursor:pointer}
      button:enabled:hover,button[aria-pressed=true],button[data-open]{background:var(--paje-color-primary,#ed862a);color:#111}
      button:disabled{opacity:.5}
      main{height:min(45vh,335px);overflow:auto;margin:10px 0}
      main button{display:block;text-align:left;width:100%;background:transparent;overflow:hidden;text-overflow:ellipsis}
      input{width:100%;box-sizing:border-box;margin-top:10px}
      output{margin-right:auto;align-self:center}
    </style><dialog aria-label="Workspace"><nav></nav><input type="search"><main></main><footer><output role="status"></output><button></button><button data-open disabled></button></footer></dialog>`
    const get=s=>ui.querySelector(s)
    const dialog=get('dialog'), nav=get('nav'), list=get('main'), filter=get('input')
    const confirm=get('[data-open]'), status=get('output'), close=get('footer button')
    const controller=new AbortController()
    let path='', rows=[], result=[], selected=new Set()
    const rules=accept.toLowerCase().split(',').map(s=>s.trim()).filter(Boolean)
    const allowed=row=>row.folder || !rules.length || rules.some(rule=>
      rule.startsWith('.') ? row.name.toLowerCase().endsWith(rule) :
      rule.endsWith('/*') ? row.type.startsWith(rule.slice(0,-1)) : row.type===rule)
    async function request(suffix='',params={}) {
      const response=await fetch(api.href+suffix+'?'+new URLSearchParams({path,...params}),
        {credentials:'include',cache:'no-store',signal:controller.signal})
      if(!response.ok) throw Error(error)
      return response
    }
    function button(parent,text,action){
      const node=document.createElement('button')
      node.textContent=text
      node.onclick=action
      parent.append(node)
      return node
    }
    function render(){
      list.replaceChildren()
      for(const row of rows){
        if(!allowed(row)||!row.name.toLowerCase().includes(filter.value.toLowerCase()))continue
        const item=button(list,(row.folder?'▸  ':'    ')+row.name,()=>{
          if(row.folder)return browse([path,row.name].filter(Boolean).join('/'))
          if(!multiple)selected.clear()
          if(selected.has(row))selected.delete(row)
          else selected.add(row)
          for(const el of list.children)el.setAttribute('aria-pressed',selected.has(el.row))
          confirm.disabled=!selected.size
          status.textContent=selected.size||''
        })
        item.row=row
        if(!row.folder){
          item.setAttribute('aria-pressed',selected.has(row))
          item.ondblclick=()=>{selected.add(row);confirm.disabled=false;confirm.click()}
        }
      }
      if(!list.children.length)list.textContent=empty
    }
    async function browse(next){
      path=next
      selected.clear()
      rows=[]
      confirm.disabled=true
      filter.value=''
      status.textContent='…'
      list.replaceChildren()
      nav.inert=true
      nav.replaceChildren()
      button(nav,'Workspace',()=>browse(''))
      const parts=path?path.split('/'):[]
      parts.forEach((name,i)=>button(nav,name,()=>browse(parts.slice(0,i+1).join('/'))))
      nav.scrollLeft=nav.scrollWidth
      try{
        rows=await (await request()).json()
        status.textContent=''
        render()
      }catch{status.textContent=error}
      finally{nav.inert=false}
    }
    confirm.textContent=open
    confirm.onclick=async()=>{
      confirm.disabled=nav.inert=list.inert=filter.disabled=true
      const files=[]
      try{
        for(const {name,size,type} of selected){
          if(pathsOnly){files.push([path,name].filter(Boolean).join('/'));continue}
          const chunks=[]
          let offset=0
          do{
            status.textContent=Math.floor(offset*100/(size||1))+'%'
            const chunk=await (await request('/arquivo',{name,size,offset})).arrayBuffer()
            if(!chunk.byteLength && offset<size)throw Error(error)
            chunks.push(chunk)
            offset+=chunk.byteLength
          }while(offset<size)
          files.push(new File(chunks,name,{type}))
        }
        result=files
        dialog.close()
      }catch{status.textContent=error}
      finally{confirm.disabled=nav.inert=list.inert=filter.disabled=false}
    }
    filter.placeholder=search
    filter.oninput=render
    close.textContent=cancel
    close.onclick=()=>dialog.close()
    document.body.append(host)
    dialog.showModal()
    browse('')
    await new Promise(resolve=>dialog.onclose=resolve)
    controller.abort()
    host.remove()
    return result
  }
  window.TriboFiles={pick}
  async function choose(input){
    const files=await pick(input)
    if(!files.length)return input.dispatchEvent(new Event('cancel',{bubbles:true}))
    const transfer=new DataTransfer()
    files.forEach(file=>transfer.items.add(file))
    input.files=transfer.files
    for(const name of ['input','change'])input.dispatchEvent(new Event(name,{bubbles:true}))
  }
  window.addEventListener('click',event=>{
    const input=event.composedPath()[0]
    if(input instanceof HTMLInputElement && input.type==='file'){
      event.preventDefault()
      if(!input.disabled)choose(input)
    }
  },true)
  for(const method of ['click','showPicker']){
    const native=HTMLInputElement.prototype[method]
    HTMLInputElement.prototype[method]=function(...args){
      if(this.type!=='file')return native.apply(this,args)
      if(!this.disabled)choose(this)
    }
  }
})()
