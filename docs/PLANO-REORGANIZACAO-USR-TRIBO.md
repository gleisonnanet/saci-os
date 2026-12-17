# Plano de Ação Revisado — Reorganização Completa do Tribo OS (`/usr/tribo`)

> **Princípios obrigatórios desta reestruturação:**
> 1. **Versionar tudo antes de mexer:** criar commit explícito + tag Git de rollback (`pre-reorg-usr-tribo-2026-12-17`) em todos os repositórios antes da primeira alteração.
> 2. **Caminho base parametrizado (`DISTRO_ROOT=/usr/tribo`):** sem espalhar o nome `saci` nem engessar o nome da distribuição no código. **`saci` fica apenas no gestor de arquivos** (`/usr/tribo/apps/saci/`).
> 3. **`/home` 100% limpa:** nenhum aplicativo, `node_modules`, runtime ou serviço vai em `/home/<usuário>/Workspace` (e quase nada em `/home/<usuário>/system`). **Todo aplicativo instalado vive em `/usr/tribo/apps/`**.
> 4. **Partição raiz (`/`, `/usr/tribo`) dimensionada dinamicamente** para comportar apps, `code-server`, `node_modules` e builds — acabando com o limite fixo de 12 GB.
> 5. **Suporte nativo a apps Git / Node.js / Web** sem precisar de API FastAPI própria (clonar → instalar dependências/compilar → escolher script de start e porta → abrir em janela do Tribo).

---

## 1. Estrutura Completa de Pastas (`/usr/tribo`)

```text
/usr/tribo/                         # Definido em uma única constante: DISTRO_ROOT=/usr/tribo
├── core/                           # BACKEND DO SISTEMA (FastAPI principal + serviços de orquestração)
│   ├── config.py                   # Constantes centrais (DISTRO_ROOT, APPS_DIR, FRONTEND_DIR, portas)
│   ├── main.py                     # Entrypoint enxuto: middlewares, core/routes e AppLoader
│   ├── server.py                   # Supervisor uvicorn (8000, 8445, 8443, 8446)
│   ├── loader.py                   # Auto-descoberta de apps (frontend dinâmico + backend + isolamento)
│   ├── runner.py                   # Gerenciador de processos para apps Git/Node/Web (start/stop/porta)
│   ├── worker.py                   # Subprocesso IPC isolado para backends Python de apps
│   ├── auth/                       # Sessão local, sessão remota HTTPS, fronteira de rede
│   └── routes/                     # Endpoints essenciais do SO (auto-carregados por glob)
│       ├── display.py              # Tela, xrandr, KMS/UEFI
│       ├── audio.py                # Áudio e dispositivos
│       ├── volumes.py              # Discos removíveis e MTP
│       ├── settings.py             # Configurações + painel (firewall, ClamAV, Tor, backup)
│       ├── store.py                # Loja, FreeBSD pkg, Ports e Assistente Git/Node
│       └── ai.py                   # IA local e voz
│
├── frontend/                       # FRONTEND DO SISTEMA (Concha Desktop + Design System)
│   ├── desktop/                    # Área de trabalho Pajé (index.html, desktop.js, css/, services/, components/)
│   ├── ui/                         # Design system compartilhado (tokens.css, forms.css, EventBus.js)
│   ├── login/                      # Tela de login e greeter
│   └── libs/                       # Bibliotecas offline (three.js, litegraph.js, monaco)
│
├── apps/                           # TODOS OS APLICATIVOS (sistema, Loja, locais e clonados via Git)
│   ├── saci/                       # Gestor de arquivos (único lugar que mantém o nome Saci)
│   │   ├── app.json                # Manifesto unificado (id, nome, tipo, runtime, serviços, créditos)
│   │   ├── frontend/               # HTML/CSS/JS/assets → servido dinamicamente em /apps/saci/
│   │   ├── backend/                # Opcional: router.py → montado dinamicamente em /api/apps/saci/
│   │   └── installer/              # Opcional: packages.txt (pkgs FreeBSD) e service.rc
│   │
│   ├── configuracoes/              # frontend/ + backend/ + installer/
│   ├── loja/                       # frontend/ + backend/
│   ├── terminal/                   # frontend/ + backend/
│   ├── code/                       # frontend/ + installer/ (code-server + tribo_code)
│   ├── discos/                     # frontend/ + backend/
│   ├── floor796/                   # frontend/ + wallpaper.json (protocolo desktop.wallpaper.*)
│   │
│   └── <app-git-node>/             # Exemplo: app clonado pelo Assistente Git/Node
│       ├── app.json                # { "runtime": "node", "script": "start", "port": 18201, ... }
│       ├── repo/                   # Repositório Git clonado + node_modules/ + dist/
│       └── start.sh                # Script editável de inicialização (cd repo && PORT=18201 npm run ...)
│
├── installer/                      # Instalador do SO (particionamento dinâmico, ZFS, criação de conta)
└── services/                       # Scripts rc.d e boot do sistema (tribo_kiosk, tribo_code, tribo_ai, etc.)
```

---

## 2. Particionamento Dinâmico no Instalador (Fim do Limite de 12 GB)

Hoje o instalador fixa `12g` para `/` (`freebsd-ufs`), deixando mais de 200 GB na `/home` e sufocando `/usr/tribo`.

**Nova regra de particionamento automático (em `tribo-install.sh`):**
- Lê o tamanho total do disco alvo (`geom disk list` / `diskinfo`).
- Calcula automaticamente o tamanho da partição raiz (`/` + `/usr/tribo`):
  - Disco `< 40 GB` (VM pequena): raiz = **50% do disco** (mín. 16 GB).
  - Disco `40 GB – 120 GB`: raiz = **35% do disco** (ex.: ~32–42 GB).
  - Disco `>= 120 GB` (PC físico típico, ex. 240 GB / 500 GB / 1 TB): raiz = **25% do disco**, com **mínimo de 48 GB** e **teto padrão de 120 GB** (ex.: num SSD de 240 GB → **60 GB para `/`** e **~179 GB ZFS para `/home`**).
- Permite também ajuste manual na tela do instalador (slider simples "Espaço do sistema e apps (`/usr/tribo`)" vs "Arquivos pessoais (`/home`)").
- **`/home` permanece 100% limpa:** apenas `/home/<conta>/Workspace` (documentos/mídia/projetos) e configurações mínimas de sessão em `/home/<conta>/system`.

---

## 3. Fluxo do Assistente de Apps Git / Node / Web (Sem API FastAPI)

1. **Clonar Git:** usuário informa URL + branch opcional → clona em `/usr/tribo/apps/<slug>/repo/`.
2. **Instalar / Compilar:** detecta `package.json` (`npm` / `yarn` / `pnpm` via `corepack`) ou `requirements.txt`, lista dependências/scripts e executa a instalação/compilação dentro do escopo da pasta com log ao vivo.
3. **Inicializador e Porta:** lista os scripts disponíveis (`start`, `preview`, `dev`, `serve`, etc.), permite escolher/editar o comando e a porta local (`127.0.0.1:<porta>`, com sugestão automática de porta livre).
4. **Salvar `app.json` + `start.sh`:** registra o app no lançador Oca.
5. **Abrir em janela do Tribo:** `core/runner.py` entra na pasta, inicia o servidor local na porta configurada, aguarda resposta HTTP e abre a página dentro de uma janela gerenciada pelo framework do Tribo (`WindowManager`).

- **Pacotes extras na ISO:** `git` e `npm` adicionados em `preparar-renderizacao.py` (`node22` e `corepack` já estão incluídos).

---

## 4. Carregamento Dinâmico, Hot Reload e Isolamento de Falhas

1. **Frontend dinâmico (`GET /apps/{slug}/{asset:path}`):** serve `/usr/tribo/apps/{slug}/frontend/{asset}` dinamicamente com `Cache-Control: no-cache` (editou arquivo ou criou pasta nova → já funciona no F5).
2. **Backend dinâmico (`core/loader.py`):** escaneia `/usr/tribo/apps/*/backend/router.py`, recarrega o worker automaticamente ao alterar `.py` (hash/mtime) e isola qualquer erro apenas naquela pasta (`GET /api/apps/status`), mantendo o restante do SO 100% operacional.
3. **Núcleo (`core/routes/*.py`):** auto-carregado por glob no `main.py` (fim dos imports manuais e fim da lista `mapped` manual no `builder.py`).

---

## 5. Plano de Execução em 6 Fases

- **Fase 0 — Versionamento e Tag de Rollback:** commit limpo com caminhos explícitos + tag `pre-reorg-usr-tribo-2026-12-17` em `saci-os` e repositórios alterados de `tribo-os/`.
- **Fase 1 — Particionamento Dinâmico + Fundação `/usr/tribo` + Builder por Diretórios:** `DISTRO_ROOT=/usr/tribo`, symlinks de transição, raiz proporcional (≥ 48 GB em discos ≥ 120 GB), `git` + `npm` na ISO.
- **Fase 2 — `AppLoader` Dinâmico + Frontend Dinâmico + Isolamento de Falhas:** `core/loader.py`, `/apps/{slug}/{asset:path}`, hot reload de `backend/router.py` e `core/routes/*.py`.
- **Fase 3 — Assistente de Apps Git / Node / Web:** `core/runner.py` + UI "Instalar do Git / Node" na Loja + abertura em janela do Tribo.
- **Fase 4 — Renomeação Limpa (`saci-*` → `tribo-*`) e Padronização dos Apps:** `saci` exclusivo para o gestor de arquivos; slugs legíveis em `/usr/tribo/apps/`.
- **Fase 5 — Nova ISO Completa, Validação em VM e Entrega no Pendrive:** validação de partições, boot, `sudo`, `code-server`, papel de parede animado, hot reload e app Node via Git.
