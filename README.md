# Saci OS

Edição de demonstração baseada no **FreeBSD 15.2** (amd64), com um instalador web próprio e o **Pajé**, uma área de trabalho em HTML, CSS e JavaScript que roda em quiosque no Firefox.

Este repositório acompanha o livro **“Construindo um Sistema Operacional com FreeBSD — A liberdade de criar sua própria área de trabalho”**. A tag `livro-v1.0` corresponde ao texto publicado.

> **Edição de laboratório.** Validada em QEMU/KVM, amd64, boot BIOS, em disco virtual vazio. O instalador **apaga o disco de destino** e, por segurança, só grava em um disco QEMU com o serial `SACI-LAB-EMPTY` com o plano confirmado. O modo de preservação exige o particionamento criado pelo Saci. Não use em um PC físico sem adaptar e testar.

## Tribo OS em imagens

Capturas da evolução do projeto após a edição do livro.

![Desktop do totem com a Loja, o Saci, o Beethoven e as Configurações do Sistema](midia/tribo-os/Tribo-OS-desktop-e-aplicativos.jpg)

![Boot e instalação em QEMU, seguidos do primeiro desktop no totem físico](midia/tribo-os/Tribo-OS-boot-e-instalacao.jpg)

## Comece em 1 minuto, sem VM

```sh
git clone --branch livro-v1.0 https://github.com/gleisonnanet/saci-os.git
cd saci-os
laboratorio/ver-apps-no-navegador.sh
```

Abra http://127.0.0.1:8080/desktop/ para ver o desktop, ou http://127.0.0.1:8080/ para ver o instalador. Nesse modo não há backend: as telas funcionam, mas nada é instalado.

## Organização

| Pasta | Conteúdo | Capítulo |
| --- | --- | --- |
| `laboratorio/` | Scripts do host: download conferido, VM de trabalho, SSH, 9P, teste da ISO | 1, 3–6, 8 |
| `web/` | Raiz servida pela mídia: instalador (`index.html`), desktop Pajé e apps em `app/` | 1, 7, 8 |
| `instalador/api/` | API FastAPI do instalador e ajuste de tela (`paje_screen.py`) | 7, 8 |
| `instalador/sistema/` | Serviço rc.d, sessão X, script de instalação no disco | 7, 8 |
| `marca/` | Ícone, mascote, fundo do boot e tema do carregador (`gfx-saci.lua`) | 7 |
| `midia/` | Lista de pacotes e o mapa do que entra na ISO | 7 |
| `builder/` | Oficina do Pajé: gera e testa a mídia | 7, 8 |

Em [LIVRO.md](LIVRO.md), cada capítulo do livro aparece ligado ao seu script.

## Os apps do Pajé

| App | Papel | Estado |
| --- | --- | --- |
| Pajé | Desktop: janelas, barra, menu e modo HUD | Funcional |
| Saci | Gerenciador de arquivos | Visual (dados em `localStorage`) |
| Curupira | Navegador | Visual |
| Uirapuru | Player de música | Visual |
| Boitatá | Player de vídeo | Visual |
| Tupã | Correio | Visual |
| Jurupari | Painel de controle | Visual; o ajuste de tela é real na mídia |
| Iara | Estúdio de imagem | Precisa de um ComfyUI acessível |

Cada app tem um `README.md` na própria pasta.

## Requisitos do host

Debian ou outro Linux com KVM, `qemu-system-x86_64`, `qemu-img`, `curl`, `xz-utils` e Python 3.11+. Para o `builder/`, são necessários também `xorriso`, FastAPI, Uvicorn e `socat`.

## Segurança

Leia [SEGURANCA.md](SEGURANCA.md) antes de gerar a mídia. A instalação remota precisa ser habilitada no assistente. No sistema instalado, use a conta administrativa e a própria senha com `doas -s` para abrir um shell de root.

## API e bibliotecas locais

Em uma instalação do Tribo, abra `https://<nome-do-pc>.local:8445/docs` para usar o Swagger ou `/redoc` para leitura. A documentação e o esquema `/openapi.json` vêm da API principal. O acesso exige uma sessão. As rotas de uso exclusivo do quiosque continuam restritas mesmo quando aparecem no esquema.

Consulte `/libs/manifest.json` para ver versão, origem, commit e SHA-256. Use `/libs/three.js/build/three.module.js` como módulo e `/libs/litegraph.js/build/litegraph.js` como script clássico, junto com `/libs/litegraph.js/css/litegraph.css`. Os arquivos residem em `/usr/local/share/tribo/libs`. O instalador extrai as distribuições da mídia. O catálogo de Ports pode exigir internet para baixar aplicativos.

## Licença

Código sob BSD-2-Clause. Componentes de terceiros e artes: ver [LICENSES/](LICENSES/README.md). FreeBSD é marca registrada da FreeBSD Foundation. Este projeto não é afiliado ao Projeto FreeBSD.
