import {globalEventBus} from "/paje-ui/js/core/EventBus.js";

// Compatibilidade com os eventos DOM já usados pelos serviços gerados.
export const barramento = {
  observe: ouvir => globalEventBus.observe(ouvir),
  on: (tipo, ouvir) => globalEventBus.on(tipo, ouvir),
  emit: (tipo, dados) => globalEventBus.emit(tipo, dados),
  dispatchEvent(evento) {
    globalEventBus.emit(evento.type, evento.detail);
    return true;
  },
  addEventListener(tipo, ouvir) {
    return globalEventBus.on(tipo, detail => ouvir(new CustomEvent(tipo, {detail})));
  }
};
