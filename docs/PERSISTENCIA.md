# Migração do armazenamento do navegador

Preferências e dados persistentes dos aplicativos do Tribo OS pertencem ao FastAPI e a um SQLite por aplicativo e por conta. Dados temporários de interface podem ficar em memória durante a sessão. Este registro deve ser consultado ao retomar qualquer aplicativo listado.

- Leitor EPUB usa SQLite do serviço de leitura para progresso, aparência e marcadores.
- Texto grava no SQLite do caderno a fonte e a visibilidade da barra lateral.
- Configurações consulta o perfil de idioma no serviço. O caminho recebido para uma análise fica somente em memória enquanto o painel abre.

A busca abaixo cobre os fontes de interface e omite bibliotecas de terceiros, código minificado e pacotes publicados. Alguns caminhos do sistema-base são cópias de aplicativos publicados. Migre primeiro o repositório que fornece o pacote. Ao retomar um aplicativo, identifique a finalidade e o proprietário de cada registro e preserve os dados existentes quando mudar o armazenamento.

## Referências encontradas

### beethoven

- `creation.js`
- `settings.js`

### boitata

- `js/services/BoitataState.js`
- `js/services/MediaLibrary.js`

### chat-tribo

- `chat.js`

### discos

- `discos.js`

### floor796

- `front.958408bee1dfa01fe2c5.js`

### iara

- `js/services/Gallery.js`
- `js/services/IaraState.js`

### instalador

- `app.js`

### loja

- `identity.js`
- `store.js`

### saci

- `js/components/SaciDialog.js`
- `js/components/SaciSidebar.js`
- `js/services/SaciState.js`
- `js/services/WorkspaceFS.js`

### saci-os/web

- `app.js`
- `app/boitata/js/services/BoitataState.js`
- `app/boitata/js/services/MediaLibrary.js`
- `app/curupira/js/services/BrowserStore.js`
- `app/curupira/js/services/CurupiraState.js`
- `app/iara/js/services/Gallery.js`
- `app/iara/js/services/IaraState.js`
- `app/paje/chat/chat.js`
- `app/paje/configuracoes/settings.js`
- `app/paje/ide/layout.js`
- `app/paje/ide/studio.js`
- `app/paje/js/components/PajeSearch.js`
- `app/paje/js/services/Agent.js`
- `app/paje/js/services/AppRegistry.js`
- `app/paje/js/services/ContextFeed.js`
- `app/paje/js/services/DesktopState.js`
- `app/paje/js/services/NativeSessions.js`
- `app/paje/js/services/PajeLocale.js`
- `app/paje/js/services/PanelPolicy.js`
- `app/paje/js/tribo-cursor.js`
- `app/paje/login/login.js`
- `app/saci/js/services/SaciState.js`
- `app/saci/js/services/WorkspaceFS.js`
- `app/tupa/js/services/MailStore.js`
- `app/tupa/js/services/TupaState.js`
- `app/uirapuru/js/services/MusicLibrary.js`
- `app/uirapuru/js/services/UirapuruState.js`
- `desktop/index.html`
- `loja/identity.js`
- `loja/store.js`
- `paje-ui/js/components/TriboTextarea.js`
- `paje-ui/js/core/Api.js`

### studio

- `layout.js`
- `studio.js`

### svgedit

- `packages/svgcanvas/core/paste-elem.js`
- `packages/svgcanvas/core/selected-elem.js`
- `packages/svgcanvas/svgcanvas.js`
- `src/editor/EditorStartup.js`
- `src/editor/extensions/ext-storage/ext-storage.js`
- `tests/e2e/clipboard.spec.js`
- `tests/e2e/helpers.js`
- `tests/unit/paste-elem.test.js`
- `tests/unit/selected-elem.test.js`
- `vite.config.mjs`

### terminal

- `assistant.js`
- `command-intel.js`
- `i18n.js`
- `index.html`
- `terminal.js`

### tribo-desktop

- `js/components/PajeSearch.js`
- `js/services/Agent.js`
- `js/services/AppRegistry.js`
- `js/services/ContextFeed.js`
- `js/services/DesktopState.js`
- `js/services/NativeSessions.js`
- `js/services/PajeLocale.js`
- `js/services/PanelPolicy.js`
- `js/tribo-cursor.js`

### tribo-inkscape

- `Editor.js`
- `extensions/ext-storage/ext-storage.js`

### tribo-snappymail

- `js/services/MailStore.js`
- `js/services/TupaState.js`

### tupa

- `js/services/MailStore.js`
- `js/services/TupaState.js`

### uirapuru

- `js/services/MusicLibrary.js`
- `js/services/UirapuruState.js`

## Dependências externas

A integração SilverBullet usa o serviço de arquivos do caderno e bloqueia o service worker na ponte do Tribo. Revise separadamente as preferências internas da interface upstream antes de qualquer atualização do SilverBullet.
