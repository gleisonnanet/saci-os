# Notificações do Tribo

O desktop recebe pedidos pelo EventBus. Os aplicativos usam o módulo da plataforma em vez de criar uma pilha própria. A API persiste as preferências da conta em `/api/settings/controls/notifications`. O canal da sessão transmite avisos ao vivo e fechamentos para os navegadores conectados. As mensagens não são salvas em histórico.

```js
import {globalEventBus as bus} from '/paje-ui/js/core/EventBus.js'

bus.emit('tribo:notify', {
  type: 'success', title: 'Documentos', message: 'Arquivo salvo.'
})
bus.emit('tribo:notify', {
  type: 'warning', title: 'Espaço disponível', message: 'Resta 1 GB.',
  mode: 'confirm', onResult: accepted => console.log(accepted)
})
bus.emit('tribo:modal', {
  type: 'info', title: 'Continuar?', message: 'Abrir a próxima pasta?',
  onResult: accepted => console.log(accepted)
})
```

Use `info`, `success`, `warning` ou `error`. Omita `mode` e `duration` para respeitar as preferências do usuário. Quando necessário, use `timer` com duração de 1000 a 60000 ms, `confirm` para OK ou `close` para ×. Para compatibilidade, `duration: 0` mantém o aviso até o fechamento. O modal responde com um booleano. Toda ação privilegiada ainda requer autorização no serviço correspondente. Envie apenas texto público da sessão, sem credenciais. Os avisos do componente PajeToast.show usam o mesmo fluxo.
