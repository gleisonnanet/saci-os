/**
 * Pajé UI — EventBus
 * Barramento de eventos global desacoplado (Pub/Sub) para comunicação entre componentes e microsserviços.
 */

export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();
    this.observers = new Set();
  }

  /**
   * Inscreve um ouvinte para um determinado evento.
   * @param {string} event 
   * @param {Function} callback 
   * @returns {Function} Função para desinscrever
   */
  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);

    return () => this.off(event, callback);
  }

  /**
   * Remove um ouvinte de evento.
   * @param {string} event 
   * @param {Function} callback 
   */
  off(event, callback) {
    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.delete(callback);
      if (eventListeners.size === 0) {
        this.listeners.delete(event);
      }
    }
  }

  /**
   * Dispara um evento transmitindo dados para todos os ouvintes registrados.
   * @param {string} event 
   * @param {any} [data] 
   */
  observe(callback) {
    this.observers.add(callback);
    return () => this.observers.delete(callback);
  }

  emit(event, data) {
    for (const observe of this.observers) {
      try { observe(event, data); }
      catch (error) { console.error("[Pajé EventBus]", error); }
    }
    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.forEach(callback => {
        try {
          callback(data);
        } catch (err) {
          if (typeof window !== 'undefined') {
            const message = String(err?.message || 'Error').slice(0,240);
            const ring = window.triboBusErrors ??= [];
            ring.push({time:Date.now(), event:String(event).slice(0,80), message});
            if (ring.length > 50) ring.shift();
          }
          console.error(`[Pajé EventBus] Erro ao executar ouvinte do evento "${event}":`, err);
        }
      });
    }
  }
}

// Módulos carregados em janelas de mesma origem usam o barramento do desktop.
let host = globalThis;
while (host.parent && host.parent !== host) {
  try {
    if (host.parent.location.origin !== host.location.origin) break;
    host = host.parent;
  } catch { break; }
}
const key = Symbol.for("paje.eventBus");
export const globalEventBus = host[key] ??= new EventBus();

// Public view state only. Commands, credentials and arbitrary bus events stay local.
globalEventBus.shareView = function shareView({read,apply,changed}) {
  if(parent===window)return;
  const target=location.protocol==='https:' ? 'https://'+location.hostname+':8445' : 'http://127.0.0.1:8000';
  const pair=new MessageChannel();
  const port=pair.port1;
  let last=JSON.stringify(read()),applying=false,queue=Promise.resolve();
  const publish=()=>{
    if(applying)return;
    const view=read();
    if(!view)return;
    const value=JSON.stringify(view);
    if(value===last||value.length>4096)return;
    last=value;
    port.postMessage(view);
  };
  port.onmessage=({data})=>{
    queue=queue.then(async()=>{
      if(data===null){last='';publish();return;}
      if(JSON.stringify(read())===JSON.stringify(data))return;
      applying=true;
      try{await apply(data);last=JSON.stringify(read());}
      finally{applying=false;}
    }).catch(err=>console.warn('Tribo view',err));
  };
  const stop=this.on(changed,publish);
  parent.postMessage({type:'tribo:view-ready'},target,[pair.port2]);
  window.addEventListener('pagehide',()=>{stop?.();port.close();},{once:true});
};

// App origins can request a notice, never forward arbitrary bus events.
if(typeof window!=='undefined' && host===window && window.parent!==window){
  const origin=location.protocol==='https:'?'https://'+location.hostname+':8445':'http://127.0.0.1:8000';
  for(const topic of ['tribo:notify','tribo:modal']){
    globalEventBus.on(topic,(data={})=>{
      const {title,message,type,duration,mode,onResult}=data;
      const ports=[];
      if(typeof onResult==='function'){
        const pair=new MessageChannel();
        pair.port1.onmessage=e=>{pair.port1.close();onResult(e.data===true)};
        ports.push(pair.port2);
      }
      parent.postMessage({type:'tribo:notice',topic,options:{title,message,type,duration,mode}},origin,ports);
    });
  }
}
