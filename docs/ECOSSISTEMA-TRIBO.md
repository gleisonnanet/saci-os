# Guia do Ecossistema Tribo OS (FreeBSD)

> **Público-alvo:** desenvolvedores que vão manter, evoluir ou criar interfaces, módulos FastAPI, aplicativos da Loja e serviços nativos do Tribo OS.
>
> **Raiz do projeto no host de desenvolvimento:** `/storage/fast/Linux`

---

## Visão Geral da Arquitetura

O Tribo OS é uma distribuição baseada em **FreeBSD 15.2 (amd64)** com desktop web próprio rodando diretamente no **Firefox em modo quiosque sobre Xorg**, sem gerenciador de janelas externo (sem Openbox, i3, GNOME ou KDE).

O código-fonte é dividido em duas árvores principais:

| Árvore | Papel | Controle de versão |
|---|---|---|
| `saci-os/` | Sistema base, boot, desktop Pajé, design system `paje-ui`, núcleo FastAPI, instalador, scripts `rc.d` e gerador de ISO (`builder/`) | 1 repositório Git |
| `tribo-os/` | Aplicativos independentes (Saci, Configurações, Code, Discos, Estúdio, Loja, etc.), catálogo assinado (`apps/`) e registro de publicadores (`registro-tribo/`) | 1 repositório Git por pasta |

### Mapa de Portas de Rede

| Porta | Protocolo | Bind | Serviço / Papel |
|---|---|---|---|
| `8000` | HTTP | `0.0.0.0` (protegido por `NetworkBoundary`) | Desktop Pajé e API principal (`main.py` via `tribo_server.py`). Na LAN, redireciona GET para HTTPS `8445` |
| `8001` | HTTP | `127.0.0.1` | Servidor estático de apps instalados (`/app/<id>/`) rodando como `nobody` (`webapps:static`) |
| `8443` | HTTPS | `0.0.0.0` | Instalador remoto (na mídia) ou diagnóstico `/diagnostico` e `/rede` (no sistema instalado) |
| `8445` | HTTPS / WSS | `0.0.0.0` | Espelho remoto autenticado do desktop e API (cookie `__Host-tribo-web`) |
| `8446` | HTTPS | `0.0.0.0` | Origem isolada para iframes dos aplicativos no acesso remoto |
| `17964` | HTTP | `127.0.0.1` | Serviço local `code-server` (app **Code**) |
| `3097` | HTTP | `127.0.0.1` | Serviço local SilverBullet (`tribo_caderno`, acessado via proxy `/api/caderno/`) |
| `18091` | HTTP | `127.0.0.1` | Servidor local `llama-server` (`tribo_ai`) |

### Onde cada camada vive (Host → ISO → Sistema Instalado)

| Camada | No host (`/storage/fast/Linux`) | Na ISO (`saci.iso`) | No FreeBSD instalado |
|---|---|---|---|
| Núcleo FastAPI | `saci-os/instalador/api/*.py` | `/usr/local/share/saci-installer/` | `/usr/local/share/saci-installer/` |
| Painel de Configurações (backend) | `tribo-os/configuracoes/servidor/painel/*.py` | `/usr/local/share/saci-installer/painel/` | `/usr/local/share/saci-installer/painel/` |
| Desktop Pajé e `paje-ui` | `saci-os/web/` | `/usr/local/share/saci-installer/ui/` | `/usr/local/share/saci-installer/ui/` |
| Loja (app de sistema) | GitHub `tribo-os/loja` (fixado em `tribo-apps.lock.json`) | `ui/loja/` + `servidor/*` no runtime | idem |
| Pacotes FreeBSD extras | `instalador/pacotes/*.pkg` e `instalador/pacotes-graficos/` | `/usr/freebsd-dist/` e `/usr/freebsd-dist/graphical/` | Instalados via `pkg add` em `/usr/local/` |
| Scripts `rc.d` | `saci-os/instalador/sistema/` | `/etc/rc.d/` ou `runtime/*.rc` | `/etc/rc.d/` e `/usr/local/etc/rc.d/` |
| Apps instalados pela Loja | `tribo-os/<app>/pacotes/<id>-<sha256>.zip` | *(atualmente só a Loja entra na ISO)* | `/var/db/saci-webapps/<id>/` (symlink para `.versao-XXXXXX`) |
| Dados do usuário | — | — | `/home/<conta>/Workspace` (arquivos) e `/home/<conta>/system` (HOME técnico) |

---

## 1. Como é criada a Interface

### 1.1. Do boot até o Firefox em quiosque

1. No boot, o serviço FreeBSD [saci_kiosk](file:///storage/fast/Linux/saci-os/instalador/sistema/saci_kiosk) executa [saci-boot-kiosk.sh](file:///storage/fast/Linux/saci-os/instalador/sistema/saci-boot-kiosk.sh).
2. No sistema instalado (`/etc/saci-desktop` existe), `saci-boot-kiosk.sh`:
   - sobe o servidor de arquivos estáticos de apps na porta `8001` como usuário sem privilégios (`chroot -u nobody -g nobody / uvicorn webapps:static`);
   - executa `tribo_lan.rc` (gera certificado TLS local em `/var/db/tribo-lan/`) e inicia o servidor principal [tribo_server.py](file:///storage/fast/Linux/saci-os/instalador/api/tribo_server.py);
   - inicia `Xorg :0` executando [saci-xsession.sh](file:///storage/fast/Linux/saci-os/instalador/sistema/saci-xsession.sh) como único cliente X.
3. `saci-xsession.sh` aguarda `http://127.0.0.1:8000/api/status`, chama o `greeter.py` (tela de login / seleção de conta que grava `/etc/saci-session-user`), prepara o perfil do Firefox e abre `http://127.0.0.1:8000/desktop/` com a conta autenticada.

### 1.2. Desktop Pajé (`saci-os/web/app/paje/`)

O desktop é uma aplicação web modular em JavaScript ES Modules puro (sem bundler obrigatório), estruturada em [index.html](file:///storage/fast/Linux/saci-os/web/app/paje/index.html):

- **Web Components da concha (`web/app/paje/js/components/`):**
  - `<paje-windows>` — gerenciador visual das janelas (cada app web roda dentro de um `<iframe>`).
  - `<paje-launcher>` (Oca) — lançador de aplicativos por categoria.
  - `<paje-panel>`, `<paje-topbar>`, `<paje-search>` — barra superior, dock/painel e busca unificada.
  - `<paje-hud>` e `<paje-radial>` — modo futurista (menu circular e telemetria).
- **Serviços de frontend (`web/app/paje/js/services/`):**
  - [AppRegistry.js](file:///storage/fast/Linux/saci-os/web/app/paje/js/services/AppRegistry.js) — catálogo em memória de apps web (`APPS`) e programas nativos FreeBSD (`NATIVE`).
  - `WindowManager.js`, `WindowLayout.js`, `WindowDividers.js`, `WindowKeys.js`, `Spaces.js` — ciclo de vida de janelas, encaixe, divisórias, atalhos e áreas virtuais.
  - `WindowSync.js` e `DesktopSession.js` — sincronização de estado entre a sessão física e o espelho remoto via `/api/tribo/windows`.
  - `Notifications.js`, `PajeLocale.js`, `PanelPolicy.js`, `FileHandlers.js` — notificações, idioma, políticas de segurança e associações de arquivos (`mimeTypes`).
  - [CodeBridge.js](file:///storage/fast/Linux/saci-os/web/app/paje/js/services/CodeBridge.js) — ponte controlada via `MessageChannel` para ações específicas do app Code (abrir pasta no Saci ou Terminal).

### 1.3. Design System (`saci-os/web/paje-ui/`)

Todos os apps devem reutilizar o design system servido em `/paje-ui/` (disponível tanto na porta `8000` quanto na origem isolada `8001`):

- **CSS:** `paje.css` (agregador), `tokens.css` (variáveis de cor, espaçamento, borda e cores de sistemas de arquivos `--paje-fs-*`), `reset.css`, `typography.css`, `surfaces.css`, `buttons.css`, `forms.css`, `tabs.css`, `windows.css`, `notifications.css`.
- **Temas:** atributo `data-theme="dark"` (padrão) ou `data-theme="light"` no `<html>`.
- **Idiomas:** suporte padrão a `pt-BR`, `en-US` e `es-ES`.
- **Comunicação via [EventBus.js](file:///storage/fast/Linux/saci-os/web/paje-ui/js/core/EventBus.js):**
  - Módulos na mesma origem compartilham `globalEventBus`.
  - Apps em origem isolada (`:8001` ou `:8446`) **não** têm acesso direto ao DOM nem às credenciais do desktop; eles podem apenas:
    - emitir `tribo:notify` e `tribo:modal` (repassados via `postMessage` para o desktop exibir notificações/modais nativos do sistema);
    - sincronizar estado público de visualização com `globalEventBus.shareView({ read, apply, changed })` usando `MessageChannel`.

### 1.4. Estrutura de um Aplicativo Web da Loja (`tribo-os/<app>/`)

Cada aplicativo opcional vive em seu próprio repositório Git dentro de `tribo-os/`. Exemplo mínimo:

```text
tribo-os/meu-app/
├── index.html          # Ponto de entrada obrigatório
├── app.css
├── app.js
├── icon.svg            # Ícone do app
├── LICENSE             # Obrigatório (validado no desempacotamento)
├── README.md
├── produto.json        # Metadados de vitrine
├── tribo.json          # Manifesto técnico validado pelo registro
├── paje.json           # Opcional: apenas se tiver backend Python (ver Parte 2)
├── requirements.txt    # Obrigatório se existir paje.json
├── servidor/           # Opcional: routers Python do módulo
└── pacotes/            # ZIPs publicados: <id>-<sha256>.zip
```

**Campos obrigatórios de `tribo.json` (validados por `tribo_registry.py` e `git_catalog.py`):**

```json
{
  "nome": "Meu App",
  "versao": "0.1.0",
  "categoria": "Ferramentas",
  "descricao": "Descrição curta do aplicativo.",
  "licenca": "BSD-2-Clause",
  "schema": 1,
  "uuid": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "id": "tribo-os--xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
  "icone": "icon.svg",
  "entrada": "index.html",
  "tipo": "web",
  "modulo": null,
  "servicos": ["tools.meuapp"],
  "dependencias": [],
  "permissoes": ["workspace.read"],
  "mimeTypes": []
}
```

Regras importantes:
- `id` deve ser exatamente `<publicador>--<uuid sem hífens>`.
- `entrada` deve ser `"index.html"`.
- `tipo` é `"web"` (app instalável/atualizável pela Loja) ou `"sistema"` (componente atualizado pela distribuição, como Loja e Terminal).
- `dependencias` lista serviços providos por outros apps (ex.: `["workspace.files"]`, provido pelo Saci). A Loja recusa instalar se o provedor não estiver instalado.
- `tribo-policy.json` (em `tribo-os/loja/servidor/tribo-policy.json`) define serviços reservados (`owners`) e nomes de montagem curtos (`mounts`, como `saci` e `discos`).

### 1.5. Isolamento de Origem e Apps Oficiais

- **Apps comuns da Loja** são instalados em `/var/db/saci-webapps/<id>/` (via symlink atômico para `.versao-XXXXXX`) e servidos pela porta isolada **`8001`** (`http://127.0.0.1:8001/app/<id>/`) ou **`8446`** em HTTPS remoto. O servidor `webapps:static` roda como `nobody`.
- **Apps oficiais do painel de sistema** (`logs`, `configuracoes`, `ide`, `chat`) também são instalados pela Loja em `/var/db/saci-webapps/<id>/`, mas possuem rotas dedicadas em `main.py` (`installed_page`) sob `/app/paje/<slug>/` na origem autenticada do desktop (`8000` / `8445`), validando `.origem-git.json` (`publicador == "tribo-os"`).

### 1.6. Ciclo de Publicação na Loja

1. Empacote o app em `tribo-os/<app>/pacotes/<id>-<sha256>.zip` (sem links simbólicos e sem arquivos/pastas começando com `.`).
2. Faça commit e push no repositório `tribo-os/<app>`.
3. Atualize o bloco do app em `tribo-os/apps/aplicativos.json` (versão, commit de 40 caracteres e `sha256` do ZIP) e gere a assinatura criptográfica `tribo-os/apps/aplicativos.sig` (verificada com `openssl dgst -sha256 -verify`).
4. Atualize o commit apontado em `tribo-os/registro-tribo/publicadores.json`.
5. No sistema, a Loja chama `POST /api/loja/apps/sincronizar` (baixa e verifica assinatura) e `POST /api/loja/apps/<id>/git` (baixa ZIP, confere SHA-256 e `tribo.json`, valida `requirements.txt`, extrai e troca o symlink atomicamente).

### 1.7. Desenvolvimento com Hot Reload na VM

Na VM QEMU (`start-vm.sh` ou `builder.py`), o host compartilha `freebsd-minimal/apps` via `virtio-9p` (`mount_tag=saciapps`, somente leitura) em `/mnt/saci-apps`:
- `saci-boot-kiosk.sh` detecta `p9fs` e pode sobrepor `desktop`, `terminal` e `tokens` via `nullfs` se houver `paje-dev/<alvo>/revision.json`.
- A rota `/live/app/<id>/` no servidor `8001` e a ação `vincular` (`<id>.link`) permitem testar um app diretamente da pasta compartilhada sem gerar nova ISO.

### 1.8. Protocolo de Papel de Parede Animado (`desktop.wallpaper.*`)

Qualquer aplicativo web da Loja pode fornecer um **papel de parede animado** descoberto automaticamente em **Configurações → Papel de parede → Papel de parede animado** (sem alterar código do desktop Pajé). Para isso, o app deve seguir o protocolo v1:

1. **Identificação em `tribo.json`:**
   - Declare um serviço único com prefixo `desktop.wallpaper.` — por exemplo: `"servicos": ["desktop.wallpaper.floor796"]`.
   - O prefixo único evita colisão no registro de serviços (`tribo_registry.py`), permitindo vários papéis de parede animados instalados ao mesmo tempo.
2. **Metadados em `wallpaper.json` na raiz do app:**
   ```json
   {
     "protocolo": 1,
     "nome": "Floor796",
     "entrada": "index.html",
     "query": "?mode=wallpaper",
     "hash": "#t0r2,687,140",
     "creditos": {
       "autor": "Pavel Sannikau",
       "projeto": "Floor796",
       "url": "https://floor796.com/"
     }
   }
   ```
   O painel de Configurações lê `creditos` e exibe o crédito e o link clicável para os desenvolvedores da arte/cena.
3. **Dois modos de execução no `index.html`:**
   - **Modo background (`?mode=wallpaper`):** deve renderizar **apenas a animação/cena**, sem menus, modais, popups, barras ou links externos (e sem chamadas a CDNs externas — 100% offline).
   - **Modo janela (aberto pelo lançador Oca):** exibe prévia, informações do projeto e créditos clicáveis aos autores.
4. **Isolamento e ciclo de vida (`postMessage`):**
   - O desktop monta o papel de parede em `<iframe class="paje-live-wallpaper">` dentro de `#paje-surface`, atrás da vinheta e dos ícones (`z-index: 0`), com `pointer-events: none`, `referrerpolicy="no-referrer"` e `sandbox="allow-scripts allow-same-origin"` (sem `allow-popups` nem `allow-top-navigation`).
   - O desktop envia ao iframe:
     - `{ type: "tribo:wallpaper:config", theme: "dark"|"light", mode: "desktop"|"futurista" }`
     - `{ type: "tribo:wallpaper:state", active: true|false }` (para pausar loops/GPU quando a sessão ficar oculta).

---

## 2. Como são criados os Servidores e Módulos em FastAPI

Existem **três lugares** onde código backend FastAPI vive no Tribo OS:

1. **Núcleo do sistema (`saci-os/instalador/api/`)** — roda privilegiado (como `root`) no processo principal para tarefas de SO, sessão, hardware, rede e orquestração.
2. **Painel de Configurações (`tribo-os/configuracoes/servidor/painel/`)** — routers privilegiados do painel de sistema (PF/firewall, ClamAV, Tor/DarkNode, backup, chaves SSH), copiados pelo `builder.py` para `/usr/local/share/saci-installer/painel/`.
3. **Módulos de domínio de apps (`tribo-os/<app>/servidor/`)** — backend Python opcional que acompanha um app da Loja e roda **isolado em processo filho sem privilégios** via `domain_modules.py` + `domain_worker.py`.

### 2.1. Processo Principal (`tribo_server.py` + `main.py`)

No sistema instalado, [tribo_server.py](file:///storage/fast/Linux/saci-os/instalador/api/tribo_server.py) inicia um único processo Python/asyncio com a mesma instância `app` de [main.py](file:///storage/fast/Linux/saci-os/instalador/api/main.py) escutando em 4 portas:

- `8000` (HTTP, com `lifespan` ativo — inicia monitores como `paje_screen` e agendador do painel)
- `8445` (HTTPS + WSS, `lifespan='off'`)
- `8443` (HTTPS diagnóstico, `lifespan='off'`)
- `8446` (HTTPS origem isolada dos apps, `lifespan='off'`)

A segurança de fronteira é aplicada por [tribo_web.py](file:///storage/fast/Linux/saci-os/instalador/api/tribo_web.py) (`NetworkBoundary` + middleware `protect`) e [desktop_auth.py](file:///storage/fast/Linux/saci-os/instalador/api/desktop_auth.py):
- Sessão local (quiosque em `127.0.0.1:8000`) e sessão remota (LAN em `:8445` via cookie `__Host-tribo-web`) são separadas.
- Nenhuma credencial ou cookie do navegador é repassado para iframes ou serviços internos.

### 2.2. Mapa dos Módulos do Núcleo (`saci-os/instalador/api/`)

| Módulo | Prefixo de rotas | Responsabilidade |
|---|---|---|
| `main.py` | `/` e `/api/status` | Aplicação principal FastAPI, montagem de estáticos, `installed_page` e inclusão dos routers |
| `desktop_auth.py` | `/api/session` | Autenticação da sessão local, bloqueio e troca de usuário |
| `system_settings.py` | `/api/settings` | Configurações gerais do sistema, inclui `tribo_controls.py` (`/controls`), fontes e tema |
| `painel/api.py` *(copiado de `tribo-os/configuracoes`)* | `/api/settings/panel` | Firewall PF, antivírus ClamAV, backups agendados, chaves SSH, DarkNode/Tor, energia |
| `webapps.py` | `/api/loja/apps` | Catálogo Git, instalação/atualização/remoção de apps web, associações MIME e app `static` (`:8001`) |
| `store.py` | `/api/loja` | Pacotes nativos, drivers de vídeo e gerenciamento via `pkg` |
| `ports_catalog.py` | `/api/loja/ports` | Consulta ao catálogo de FreeBSD Ports (`ports.sqlite`) |
| `domain_modules.py` + `domain_worker.py` | `/api/apps/{ident}/{path}` | Despacho e isolamento em subprocesso IPC dos módulos Python dos apps da Loja |
| `paje_screen.py` | `/api/paje/tela` | Detecção, hotplug, resolução e margens por EDID via `xrandr` |
| `volumes.py` + `mtp_driver.py` | `/api/volumes` | Montagem conservadora (somente leitura) de discos externos e MTP |
| `partition_admin.py` | `/api/partition-admin` | Inventário/operações administrativas de partições (para o app Discos) |
| `tribo_audio.py` + `tribo_audio_ports.py` | `/api/audio` | Controle de volume, saídas e dispositivos de áudio |
| `tribo_ai.py` | `/api/ai` | Integração com o servidor local de IA (`llama-server` na porta `18091`) |
| `tribo_voice.py` + `tribo_speech*.py` + `tribo_vad.py` + `tribo_vox.py` | `/api/voice` | Reconhecimento e síntese de voz (Piper/VAD) |
| `tribo_av.py` | `/api/hardware` | Teste e diagnóstico de vídeo/áudio |
| `tribo_windows.py` + `tribo_cursor.py` + `tribo_pointer.py` | `/api/tribo/windows`, `/api/tribo/cursor` | Sincronização de janelas e ponteiro entre tela física e espelho remoto |
| `tribo_lan.py` + `tribo_web.py` | `/api/web/*`, `/diagnostico` | Descoberta mDNS/Avahi, autenticação remota e fronteira HTTP/HTTPS |
| `tribo_caderno.py` | `/api/caderno/*` | Proxy autenticado para o SilverBullet local (`127.0.0.1:3097`) *(atenção: hoje fora do `builder.py`, ver Parte 4)* |
| `install_targets.py`, `install_profile.py`, `install_remote.py` | rotas do instalador | Inventário de discos, criação/preservação de conta e instalador remoto (`:8443`) |

> [!CAUTION]
> **Armadilha crítica ao criar um arquivo `.py` no núcleo:** o [builder.py](file:///storage/fast/Linux/saci-os/builder/builder.py#L160-L246) **não** copia `instalador/api/` inteiro por glob — ele usa uma lista explícita chamada `mapped`. Qualquer novo `.py` criado em `instalador/api/` que não seja adicionado a `mapped` **ficará de fora da ISO**!

### 2.3. Como criar um Novo Router no Núcleo

1. Crie `saci-os/instalador/api/tribo_meu_modulo.py` exportando `router = APIRouter(prefix='/api/meu-modulo')`.
2. Valide autenticação e origem (use `check_local` / `authorized` conforme o nível de acesso).
3. Registre em [main.py](file:///storage/fast/Linux/saci-os/instalador/api/main.py):
   ```python
   from tribo_meu_modulo import router as meu_modulo_router
   app.include_router(meu_modulo_router)
   ```
4. **Adicione o arquivo em `mapped`** dentro de [builder.py](file:///storage/fast/Linux/saci-os/builder/builder.py):
   ```python
   (INST/"api/tribo_meu_modulo.py", runtime + "tribo_meu_modulo.py"),
   ```
5. Escreva testes unitários em `saci-os/tests/` e execute com:
   ```bash
   cd /storage/fast/Linux/saci-os
   PYTHONPATH=instalador/api python3 tests/meu_teste.py
   ```

### 2.4. Como criar um Módulo Python de Aplicativo (Backend isolado da Loja)

Quando um aplicativo da Loja precisa de lógica backend (exemplos reais: `tribo-os/saci`, `tribo-os/discos`, `tribo-os/suporte`), ele **não** entra no processo principal como root. Em vez disso:

```mermaid
sequenceDiagram
    participant App as Iframe do App (:8001)
    participant API as main.py (:8000 / :8445)
    participant DM as domain_modules.py
    participant W as domain_worker.py (subprocesso nobody)

    App->>API: GET /api/apps/<id>/status
    API->>DM: dispatch_worker(ident, path, request)
    DM->>DM: Valida origem, política (painel.desktop.enforce) e revisão
    DM->>W: Envia requisição JSON+base64 via socketpair IPC
    W->>W: Executa app ASGI interno (APIRouter do app)
    W-->>DM: Resposta JSON+base64 (máx. 8 MiB, timeout 15s)
    DM-->>App: HTTP Response (CSP sandbox, nosniff)
```

**Contrato obrigatório do app com módulo Python:**

1. Em `tribo.json`: declarar `"modulo": "servidor.meu_mod:router"`.
2. Criar `paje.json` na raiz do app:
   ```json
   {
     "modulo": "servidor.meu_mod:router"
   }
   ```
3. Criar `requirements.txt` na raiz do app listando apenas bibliotecas **já instaladas no sistema** (ex.: `fastapi`). Na instalação pela Loja, `validate_python_dependencies()` confere cada linha contra `importlib.metadata.version()` e grava `.erro-<id>.json` se faltar biblioteca.
4. Criar `servidor/meu_mod.py` exportando um `APIRouter`:
   ```python
   from fastapi import APIRouter

   router = APIRouter()

   @router.get("/status")
   def status():
       return {"ok": True}
   ```
5. No frontend do app, chamar `fetch("http://127.0.0.1:8000/api/apps/<id>/status")` (ou usando o serviço: `/api/apps/service-<nome.servico>/status`).
6. **Regras de isolamento aplicadas automaticamente:**
   - Roda com `python -I -B` (modo isolado, sem escrever `__pycache__`) como usuário `nobody` (exceto o provedor oficial de `workspace.files`, o Saci, cujo código é conferido byte a byte contra `instalador/api/saci_files` antes de rodar como o usuário da sessão).
   - Sem porta TCP aberta — comunicação exclusiva por `socketpair`.
   - Limite de 8 MiB por requisição/resposta e timeout de 15 segundos.
   - Se o módulo lançar exceção não tratada (HTTP 500), `domain_modules.py` registra o erro em `/var/db/saci-webapps/.execucao-<id>.json` para exibição na Loja.

---

## 3. Como são adicionados Novos Serviços de Sistema

Aplicativos da Loja **nunca** têm permissão para rodar `pkg install`, alterar `/etc/rc.conf` ou instalar daemons privilegiados. Quando um aplicativo depende de um serviço nativo do FreeBSD (como `code-server`, `llama-server`, `silverbullet`, `tor` ou `clamav`), ele se divide em duas metades:

1. **Metade de sistema (ISO + Instalador):** pacotes FreeBSD + script `rc.d` + ativação no `rc.conf` + provisionamento de diretórios/segredos na instalação.
2. **Metade web (Loja):** interface HTML/JS que conversa com o serviço em `127.0.0.1:<porta>` (diretamente no console local, como o **Code**, ou via proxy autenticado no núcleo FastAPI, como o **Texto/Caderno** via `tribo_caderno.py`).

### Fluxo Completo: do Builder à Máquina Instalada

```mermaid
flowchart TD
    A["1. preparar-renderizacao.py (roots)"] --> B["instalador/pacotes-graficos/manifest.json + *.pkg"]
    C["2. instalador/sistema/tribo_X (script rc.d)"] --> D["3. builder.py (mapped + verificação SHA-256)"]
    B --> D
    E["tribo_apps.py (apps/Loja)"] --> D
    D --> F["saci-os/builder/saidas/saci.iso"]
    F --> G["4. Boot da ISO → saci-install-lab.sh"]
    G --> G1["Extrai base.txz + kernel.txz + cp -a /usr/local"]
    G1 --> G2["pkg add de instalador/pacotes/*.pkg e graphical/manifest.json"]
    G2 --> G3["Instala /usr/local/etc/rc.d/tribo_X + grava rc.conf + gera segredos locais"]
    G3 --> G4["Instala/ativa apps em /var/db/saci-webapps/"]
    G4 --> H["5. Primeiro boot no PC: serviço sobe automaticamente e app web funciona"]
```

### Receita em 6 Passos (usando o `code-server` como exemplo real)

#### Passo 1 — Declarar os pacotes FreeBSD (dependências fortes)
Edite `roots` em [preparar-renderizacao.py](file:///storage/fast/Linux/saci-os/builder/preparar-renderizacao.py#L32):
```python
roots = (
    'py312-sqlalchemy20', 'py312-paramiko', 'nss', 'tor', 'hunspell',
    'xpra', 'py312-websockets', 'xorg-vfbserver', 'xf86-video-scfb',
    'numlockx', 'xset', 'doas',
    'code-server',  # puxa automaticamente node22, ripgrep, libsecret, etc.
)
```
Ao rodar o builder, `preparar-renderizacao.py` consulta `https://pkg.freebsd.org/FreeBSD:15:amd64/quarterly/packagesite.pkg`, resolve todo o grafo de dependências contra a ABI da ISO base, valida checksum BLAKE2b de cada `.pkg` e congela tudo em `instalador/pacotes-graficos/manifest.json`.
- O instalador ([saci-install-lab.sh](file:///storage/fast/Linux/saci-os/instalador/sistema/saci-install-lab.sh#L196-L212)) já lê `manifest.json` e executa `pkg add` em todos os pacotes na ordem correta, **100% offline**.

#### Passo 2 — Criar o script `rc.d` portátil (sem usuário fixo)
Crie `saci-os/instalador/sistema/tribo_code` seguindo o padrão FreeBSD `rc.subr`:
- **Nunca fixe um nome de usuário** (como `gleison`): leia a conta padrão de `/var/db/tribo-default-user` (gravada pelo instalador) ou permita sobrescrita via `tribo_code_user` no `/etc/rc.conf`.
- **Use `start_precmd` idempotente:** garanta que o diretório de projetos (`/home/<conta>/Workspace/Projects`), o diretório de estado (`/var/db/tribo-code/<conta>`) e o `config.yaml` existam com permissões restritas (`0600`).
- **Segredos nunca entram na ISO:** se o serviço precisa de senha ou API key (ex.: `config.yaml` do `code-server` ou `/usr/local/etc/tribo-ai.key`), gere-a com `openssl rand -hex 24` na instalação ou no primeiro `start_precmd`.
- **Restrinja a interface de rede:** sempre `--bind-addr 127.0.0.1:17964` (loopback).
- **Implemente `stop`/`status` corretamente** usando `pidfile` e `daemon` do FreeBSD.

#### Passo 3 — Empacotar o script no `builder.py`
Adicione o script à lista `mapped` em [builder.py](file:///storage/fast/Linux/saci-os/builder/builder.py#L160-L237):
```python
(INST/"sistema/tribo_code", runtime + "tribo_code.rc"),
```
E adicione-o também ao bloco de verificação pós-gravação (`files = {...}` em [builder.py](file:///storage/fast/Linux/saci-os/builder/builder.py#L330-L340)), garantindo que o build falhe se o arquivo não for gravado corretamente na ISO.

#### Passo 4 — Instalar e habilitar no `saci-install-lab.sh`
Em [saci-install-lab.sh](file:///storage/fast/Linux/saci-os/instalador/sistema/saci-install-lab.sh), após a execução de `tribo-services.sh` e `install_profile.py apply`:
```sh
install -m 555 "$runtime/tribo_code.rc" "$target/usr/local/etc/rc.d/tribo_code"
printf 'tribo_code_enable="YES"\n' >> "$target/etc/rc.conf"
```
Se o serviço exige uma conta dedicada de sistema (como `triboai` ou `_tor`), crie o grupo/usuário via `chroot "$target" pw groupadd/useradd` no mesmo padrão já usado para `messagebus` e `avahi` (linhas 301–306 de `saci-install-lab.sh`).

#### Passo 5 — Conectar a interface web
No app da Loja (ex.: [tribo-os/code/code.js](file:///storage/fast/Linux/tribo-os/code/code.js)), a interface verifica `http://127.0.0.1:17964/healthz` e carrega o iframe local. Para serviços que também precisam funcionar no espelho remoto HTTPS (`8445`), exponha um proxy autenticado no núcleo FastAPI (seguindo o modelo de [tribo_caderno.py](file:///storage/fast/Linux/saci-os/instalador/api/tribo_caderno.py)) sem nunca repassar cookies do navegador.

#### Passo 6 — Versionar no Git e testar na VM
1. Faça `git add` com caminhos explícitos em `saci-os` (nunca deixe scripts de sistema como arquivos *untracked*).
2. Gere a ISO com `/storage/fast/Linux/criar-nova-iso.sh`.
3. Teste a instalação limpa em uma VM QEMU descartável (`start-vm.sh`), confirme `service tribo_code status`, verifique `fetch -qo - http://127.0.0.1:17964/healthz` e abra o app no desktop antes de gravar no pendrive.

---

## 4. Inconsistências Atuais Identificadas (Para Correção na Próxima Etapa)

Esta lista registra o que hoje diverge entre o sistema de desenvolvimento/PC físico e o que entra na ISO, servindo de checklist para a etapa de correção:

1. **`code-server` ausente da ISO e script quebrado para novas instalações:**
   - `code-server` não está em `preparar-renderizacao.py` (`roots`).
   - `instalador/sistema/tribo_code` não está em `builder.py` (`mapped`) nem em `saci-install-lab.sh`, está *untracked* no Git, tem o usuário `gleison` fixo e tenta rodar `chroot` sem montar o runtime do `node` dentro de `/var/db/tribo-code-compare`.
2. **Outros scripts `rc.d` sem empacotamento e *untracked* no Git:**
   - `tribo_ai`, `tribo_caderno` e `tribo_lfm2` existem em `instalador/sistema/`, mas não entram na ISO nem são instalados pelo `saci-install-lab.sh`.
3. **Arquivo do núcleo fora do `builder.py`:**
   - `instalador/api/tribo_caderno.py` existe na árvore de fontes, mas não está na lista `mapped` de `builder.py`.
   - (`tribo_registry.py` e `tribo-policy.json` entram hoje via `tribo_apps.py` a partir do ZIP da Loja em `tribo-os/loja/servidor/` — convém manter apenas uma fonte de verdade.)
4. **Pacotes instalados à mão no PC (registrados em `RETOMAR.md`):**
   - `clamav` (usado pelo painel de antivírus em Configurações) ainda não está em `preparar-renderizacao.py`.
   - `py312-paramiko`, `nss` e `tor` já foram adicionados ao `roots` de `preparar-renderizacao.py`, mas é preciso confirmar que o `manifest.json` foi regenerado e que a ISO nova os inclui.
5. **Apps da Loja não vêm pré-instalados na ISO:**
   - Hoje `tribo_apps.py` empacota apenas a **Loja** (e `tribo-apps.lock.json` ainda aponta para a Loja `0.1.8`, enquanto o catálogo atual está em `0.1.10`).
   - Para que todos os 18 apps do catálogo `tribo-os/apps/aplicativos.json` já fiquem instalados e funcionais logo após a formatação, o builder precisa incluir os pacotes verificados (e o `.catalogo-git.json`) e o instalador precisa desempacotá-los em `$target/var/db/saci-webapps/` com a mesma estrutura de symlink e `.origem-git.json` usada pela Loja.
6. **Auditoria pendente no PC físico:**
   - Assim que o acesso SSH somente leitura ao PC (`192.168.15.19`) for liberado, vamos conferir `pkg prime-list`, `/usr/local/etc/rc.d`, `/etc/rc.conf` e diffs em `/usr/local/share/saci-installer` para garantir que nenhum ajuste manual feito no PC fique de fora da nova ISO.
