const labels = {
  pt:['Monitores','Resolução','Orientação','Frequência','Normal','Esquerda · 90°','Direita · 90°','Invertida · 180°','Testar','Manter ajuste','Confirme em até 20 segundos.','A orientação depende do driver deste monitor.','Padrão do driver'],
  en:['Displays','Resolution','Orientation','Refresh rate','Normal','Left · 90°','Right · 90°','Inverted · 180°','Test','Keep settings','Confirm within 20 seconds.','Rotation depends on the display driver.','Driver default'],
  es:['Monitores','Resolución','Orientación','Frecuencia','Normal','Izquierda · 90°','Derecha · 90°','Invertida · 180°','Probar','Conservar ajuste','Confirma en 20 segundos.','La orientación depende del controlador.','Predeterminada']
};
class TriboMonitor extends HTMLElement {
  connectedCallback(){
    this.innerHTML='<fieldset class="paje-settings-group"><legend></legend><label class="paje-field"><span></span><select name="modo"></select></label><label class="paje-field"><span></span><select name="orientacao"></select></label><label class="paje-field"><span></span><select name="hz"></select></label><div class="paje-field-actions"><button type="button" data-test></button><button type="button" data-keep hidden></button><output role="status"></output></div></fieldset>';
    const style=document.createElement('style');
    style.textContent='tribo-monitor [hidden]{display:none!important} tribo-monitor .paje-field{display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap} tribo-monitor .paje-field select{max-width:100%} tribo-monitor .firmware-info{display:grid;gap:.8rem} tribo-monitor .firmware-info button{justify-self:start}';
    this.prepend(style);
    const lang=document.documentElement.lang.slice(0,2);
    const text=({
      en:['Display','Primary','Layout','Extend right','Extend down','Mirror','Detect displays','Waiting for display'],
      es:['Pantalla','Principal','Disposición','Extender a la derecha','Extender hacia abajo','Duplicar','Detectar pantallas','Esperando pantalla']
    })[lang]||['Monitor','Principal','Disposição','Estender à direita','Estender abaixo','Espelhar','Detectar monitores','Aguardando monitor'];
    this.waiting=text[7];
    const field=(title)=>{
      const label=document.createElement('label');
      label.className='paje-field';
      const select=document.createElement('select');
      label.append(title,select);
      this.querySelector('label:has(span)').before(label);
      return select;
    };
    this.output=field(text[0]);
    this.primary=field(text[1]);
    this.layout=field(text[2]);
    ['right','below','mirror'].forEach((v,i)=>this.layout.add(new Option(text[i+3],v)));
    this.output.onchange=()=>this.showScreen();
    const detect=document.createElement('button');
    detect.type='button';detect.textContent=text[6];
    detect.onclick=()=>this.change('detectar',{});
    this.querySelector('.paje-field-actions').prepend(detect);
    this.mode=this.querySelector('[name=modo]');this.orientation=this.querySelector('[name=orientacao]');this.rate=this.querySelector('[name=hz]');
    this.test=this.querySelector('[data-test]');this.keep=this.querySelector('[data-keep]');this.note=this.querySelector('output');
    this.buildMargins(lang);
    this.buildFirmware(lang);
    this.mode.onchange=()=>this.rates();
    this.test.onclick=()=>this.change('testar',{saida:this.output.value,principal:this.primary.value,layout:this.layout.value,modo:this.mode.value,orientacao:this.orientation.value,hz:this.rate.value,
      ...(this.state.limites ? {monitor:this.state.id,margem_h:this.horizontal.value,margem_v:this.vertical.value} : {})});
    this.keep.onclick=()=>this.change('confirmar',{teste:this.state.teste});
    this.test.disabled=true;
  }
  buildFirmware(lang){
    const words=({
      en:['Maximum resolution at startup','Automatic driver selection','Save for next boot','Basic UEFI mode (SCFB) cannot change resolution live and depends on firmware GOP modes. Activate the KMS driver for instant resolution switching (including 4K).','Saved. Restart to apply.','Activate video driver (KMS) now'],
      es:['Resolución máxima al iniciar','Controlador automático','Guardar para el próximo inicio','El modo básico UEFI (SCFB) no cambia la resolución en vivo y depende del firmware GOP. Activa el controlador KMS para cambiar resoluciones al instante (incluido 4K).','Guardado. Reinicia para aplicar.','Activar controlador de vídeo (KMS) ahora']
    })[lang]||['Resolução máxima ao iniciar','Driver automático','Salvar para o próximo início','O modo básico UEFI (SCFB) não troca a resolução em tempo real e depende dos modos do firmware GOP. Ative o driver KMS para trocar resoluções (inclusive 4K) na hora, sem reiniciar o PC.','Salvo. Reinicie para aplicar.','Ativar driver de vídeo (KMS) agora'];
    this.firmware=document.createElement('section');
    this.firmware.hidden=true;
    this.firmware.className='firmware-info';
    this.currentLabel=({en:'Current resolution',es:'Resolución actual'})[lang]||'Resolução atual';
    this.bootWords=({
      en:['UEFI startup mode','The firmware selected a different resolution. Check display settings in UEFI.','Pending restart'],
      es:['Modo de inicio UEFI','El firmware eligió una resolución distinta. Revisa la configuración de pantalla en UEFI.','Reinicio pendiente']
    })[lang]||['Modo de vídeo no boot UEFI','O firmware selecionou outra resolução. Confira as opções de vídeo no UEFI.','Reinicialização pendente'];
    this.firmware.innerHTML=`<div class="paje-field"><span>${this.currentLabel}</span><strong data-current></strong></div><div class="paje-field" data-boot><span>${this.bootWords[0]}</span><strong></strong></div><strong>${words[0]}</strong><div class="efi-options" role="group" aria-label="${words[0]}"></div>
      <small data-boot-note role="status"></small><p>${words[3]}</p><div style="display:flex;gap:.5rem;flex-wrap:wrap"><button class="paje-btn paje-btn-primary" type="button" data-save-fw>${words[2]}</button><button class="paje-btn paje-btn-secondary" type="button" data-activate-kms>${words[5]}</button></div>`;
    this.querySelector('.paje-field-actions').before(this.firmware);
    this.optionsBox=this.firmware.querySelector('.efi-options');
    this.optionsBox.style.cssText='display:grid;gap:.4rem;grid-template-columns:repeat(auto-fit,minmax(8rem,1fr))';
    this.limit='';
    this.renderLimits=firmware=>{
      this.limit=firmware.selecionado;
      this.optionsBox.replaceChildren();
      for(const mode of [...firmware.limites,'auto']){
        const button=document.createElement('button');
        button.type='button';
        button.textContent=mode==='auto'?words[1]:mode.replace('x',' × ');
        button.dataset.mode=mode;
        button.style.justifySelf='stretch';
        if(mode==='auto')button.style.gridColumn='1/-1';
        button.onclick=()=>{
          this.limit=mode;
          this.note.textContent=button.textContent;
          this.highlightLimit();
        };
        this.optionsBox.append(button);
      }
      this.highlightLimit();
    };
    this.highlightLimit=()=>{
      for(const button of this.optionsBox.children){
        const selected=button.dataset.mode===this.limit;
        button.setAttribute('aria-pressed',String(selected));
        button.className='paje-btn '+(selected?'paje-btn-primary':'paje-btn-secondary');
      }
    };
    const save=this.firmware.querySelector('[data-save-fw]');
    save.onclick=async()=>{
      save.disabled=true;this.optionsBox.inert=true;
      try{
        const res=await fetch('/api/paje/tela/firmware?'+new URLSearchParams({limite:this.limit}),{method:'POST'});
        if(!res.ok)throw Error((await res.json()).detail);
        const saved=await res.json();
        this.renderLimits(saved);
        this.showBoot(saved);
        this.note.textContent=words[4];
      }catch(error){this.note.textContent=error.message}
      finally{save.disabled=false;this.optionsBox.inert=false}
    };
    const kmsBtn=this.firmware.querySelector('[data-activate-kms]');
    kmsBtn.onclick=async()=>{
      kmsBtn.disabled=save.disabled=true;
      try{
        const res=await fetch('/api/paje/tela/ativar-driver',{method:'POST'});
        if(!res.ok)throw Error((await res.json()).detail);
        const out=await res.json();
        this.note.textContent=out.recarregando?'Recarregando sessão gráfica com driver KMS…':words[4];
      }catch(error){this.note.textContent=error.message}
      finally{kmsBtn.disabled=save.disabled=false}
    };
  }
  showBoot({modo_boot,limite_boot,selecionado}){
    const row=this.firmware.querySelector('[data-boot]');
    row.hidden=!modo_boot;
    row.querySelector('strong').textContent=modo_boot?.replace('x',' × ')||'';
    const note=this.firmware.querySelector('[data-boot-note]');
    note.textContent=!modo_boot||selecionado==='auto'?'':limite_boot!==selecionado?
      this.bootWords[2]:modo_boot!==selecionado?this.bootWords[1]:'';
    note.hidden=!note.textContent;
  }
  buildMargins(lang){
    const words=({
      en:['Screen margins','Left and right','Top and bottom','Reset margins','Increase margins if the edges are cut off.','Margins unavailable for this display.'],
      es:['Márgenes de pantalla','Izquierda y derecha','Arriba y abajo','Restablecer márgenes','Aumenta los márgenes si se recortan los bordes.','Márgenes no disponibles para esta pantalla.']
    })[lang]||['Margens da tela','Esquerda e direita','Superior e inferior','Zerar margens','Aumente as margens se a imagem estiver cortada nas bordas.','Ajuste de margens indisponível neste monitor.'];
    this.margins=document.createElement('section');
    this.margins.hidden=true;
    this.margins.innerHTML=`<strong>${words[0]}</strong><p>${words[4]}</p>
      <div></div><button type="button" class="paje-btn paje-btn-ghost">${words[3]}</button>`;
    this.unsupported=document.createElement('small');
    this.unsupported.textContent=words[5];
    this.unsupported.hidden=true;
    this.querySelector('.paje-field-actions').before(this.margins,this.unsupported);
    const slider=(title,axis)=>{
      const row=document.createElement('label');
      row.className='paje-field';
      row.style.cssText='gap:.6rem;flex-wrap:wrap;margin:.6rem 0';
      const input=document.createElement('input');
      input.type='range';input.min=0;input.step=1;input.name='margem_'+axis;
      input.style.cssText='flex:1;min-width:5rem;accent-color:var(--paje-color-primary)';
      const value=document.createElement('strong');
      value.style.cssText='min-width:4em;text-align:end;font-variant-numeric:tabular-nums';
      input.oninput=()=>{value.textContent=input.value+' px';input.setAttribute('aria-valuetext',value.textContent)};
      row.append(title,input,value);
      this.margins.querySelector('div').append(row);
      return input;
    };
    this.horizontal=slider(words[1],'h');
    this.vertical=slider(words[2],'v');
    this.margins.querySelector('button').onclick=()=>{
      for(const input of [this.horizontal,this.vertical]){input.value=0;input.oninput()}
    };
  }
  disconnectedCallback(){clearTimeout(this.timer)}
  rates(){
    this.rate.replaceChildren(...this.state.frequencias[this.mode.value].map(h=>new Option(Number(h)?h+' Hz':this.words[12],h)));
    this.rate.disabled=this.rate.options.length<=1;
    if(this.mode.value===this.state.atual)this.rate.value=this.state.hz;
  }
  async refresh(){
    clearTimeout(this.timer);
    this.words=labels[document.documentElement.lang.slice(0,2)]||labels.pt;
    this.querySelector('legend').textContent=this.words[0];
    this.querySelectorAll('label span').forEach((span,i)=>span.textContent=this.words[i+1]);
    this.test.textContent=this.words[8];this.keep.textContent=this.words[9];
    try{
      const response=await fetch('/api/paje/tela',{cache:'no-store'});const data=await response.json();
      if(!response.ok)throw Error(data.detail);
      this.screens=data.telas||[data];
      this.keep.hidden=!data.teste;
      for(const field of [this.output,this.primary,this.layout])field.parentElement.hidden=this.screens.length<2;
      for(const field of [this.mode,this.orientation,this.rate])field.parentElement.hidden=!this.screens.length;
      if(!this.screens.length){
        this.firmware.hidden=this.margins.hidden=this.unsupported.hidden=true;
        this.test.disabled=true;this.note.textContent=this.waiting;
        if(this.isConnected)this.timer=setTimeout(()=>this.refresh(),3000);
        return;
      }
      const selected=this.output.value;
      for(const field of [this.output,this.primary]){
        field.replaceChildren(...this.screens.map(p=>new Option(p.saida,p.saida)));
        field.value=data.saida;
      }
      if(this.screens.some(p=>p.saida===selected))this.output.value=selected;
      this.layout.value=this.screens.some(p=>Number(p.pos?.[0]))?'right':
        this.screens.some(p=>Number(p.pos?.[1]))?'below':'mirror';
      this.token=data.teste;
      this.showScreen();
      if(data.teste&&this.isConnected)this.timer=setTimeout(()=>this.refresh(),1000);
    }catch(error){this.note.textContent=error.message;this.test.disabled=true;this.keep.hidden=true}
  }
  showScreen(){
      const data={...this.screens.find(p=>p.saida===this.output.value),teste:this.token};
      this.state=data;
      this.margins.hidden=!data.limites;
      this.firmware.hidden=!data.firmware;
      this.unsupported.hidden=!!data.limites||!!data.firmware;
      for(const field of [this.mode,this.orientation,this.rate])field.parentElement.hidden=!!data.firmware;
      if(data.firmware){
        this.firmware.querySelector('[data-current]').textContent=data.geometria.replace('x',' × ');
        this.renderLimits(data.firmware);
        this.showBoot(data.firmware);
      }
      this.test.hidden=!!data.firmware;
      if(data.limites){
        for(const [axis,input] of [['h',this.horizontal],['v',this.vertical]]){
          input.max=data.limites[axis];
          input.value=data.margens[axis];
          input.disabled=!!data.teste;
          input.oninput();
        }
        this.margins.querySelector('button').disabled=!!data.teste;
      }
      this.mode.replaceChildren(...data.modos.map(m=>new Option(m,m)));this.mode.value=data.atual;
      this.orientation.replaceChildren(...data.orientacoes.map(o=>new Option(this.words[4+['normal','left','right','inverted'].indexOf(o)],o)));
      this.orientation.value=data.orientacao;this.rates();
      this.mode.disabled=data.modos.length===1;
      this.orientation.disabled=data.orientacoes.length===1;
      this.rate.disabled=this.rate.options.length<=1;
      this.test.disabled=!!data.teste||(!data.limites&&this.screens.length===1&&(this.mode.disabled&&this.orientation.disabled&&this.rate.disabled));this.keep.hidden=!data.teste;
      this.note.textContent=data.firmware?'UEFI · SCFB':data.teste?this.words[10]:(data.driver || data.saida)+' · '+data.geometria+(data.orientacoes.length===1?' · '+this.words[11]:'');
  }
  async change(action,params){
    this.test.disabled=this.keep.disabled=true;
    try{
      const response=await fetch('/api/paje/tela/'+action+'?'+new URLSearchParams(params),{method:'POST'});
      if(!response.ok)throw Error((await response.json()).detail);
      await this.refresh();
    }catch(error){await this.refresh();this.note.textContent=error.message}
    finally{this.keep.disabled=false}
  }
}
customElements.define('tribo-monitor',TriboMonitor);
