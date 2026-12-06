# Iara — Estúdio de Imagem do Pajé OS

A sereia do rio: a imagem refletida na água. Primeira aplicação do Pajé OS que
**funciona de verdade hoje** — o ComfyUI já existe e fala HTTP, então não há o
que simular.

Descrição → imagem → ajustes → arquivo.

## Como executar

Esta aplicação precisa do backend (ele resolve o CORS e serve tudo na mesma
origem):

```bash
pip install fastapi uvicorn httpx
uvicorn backend.main:app --reload --port 8000
# http://localhost:8000/IaraStudio/index.html
```

O selo no topo diz o estado dos serviços: *ComfyUI pronto*, *ComfyUI
indisponível* ou *backend fora do ar*.

## Por que o backend é obrigatório aqui

O ComfyUI **não envia cabeçalhos CORS**. Medido, não suposto:

```
curl -sI -H "Origin: http://localhost:8777" .../system_stats  → 200, sem Access-Control-Allow-Origin
fetch(...) no navegador                                        → "Failed to fetch"
```

A ponte em `backend/main.py` repassa `/api/comfy/*` na mesma origem. A
alternativa seria subir o ComfyUI com `--enable-cors-header`, mas a ponte é
melhor: ela é o começo do backend que os outros apps também vão usar, e evita
expor o ComfyUI ao navegador diretamente.

## Estrutura

```
IaraStudio/
├── index.html
├── image/logo/
├── workflows/
│   └── text_to_image.json      fluxo base (krea2 turbo, 8 passos)
├── css/
│   ├── iara.css                entrada e tokens
│   ├── shell.css               janela, barra superior, galeria
│   ├── stage.css               palco e estado de geração
│   └── panels.css              geração e ajustes
└── js/
    ├── iara.js                 orquestrador do ciclo de geração
    ├── services/
    │   ├── ComfyClient.js      ponte: enfileirar, acompanhar, baixar
    │   ├── Workflows.js        controles → fluxo de API
    │   ├── Gallery.js          histórico de gerações
    │   └── IaraState.js        parâmetros, ajustes e preferências
    └── components/
        ├── IaraMark.js
        ├── IaraToolbar.js      arquivo e estado dos serviços
        ├── IaraStage.js        canvas, zoom, exportação
        ├── IaraPanel.js        descrição, formato, semente, ajustes
        └── IaraGallery.js      tira de gerações
```

## O que é real

- **Geração** — enfileira no ComfyUI, acompanha a fila e o tempo decorrido,
  traz a imagem para o canvas. 512×512 em cerca de 16 s no servidor de casa.
- **Semente** — registrada em cada geração; repetir a semente com os mesmos
  parâmetros repete a imagem. A galeria devolve os parâmetros junto da imagem.
- **Lote** — até 4 imagens por geração, todas vão para a galeria.
- **Ajustes** — brilho, contraste, saturação, matiz, desfoque, sépia e
  inversão, aplicados com `ctx.filter` no desenho do canvas. Não é efeito de
  CSS: os pixels mudam mesmo, e a exportação sai do mesmo canvas — o que se vê
  é o que se salva.
- **Arquivo** — abrir imagem do disco (ou arrastar para a janela) e exportar
  PNG.

A galeria guarda metadados e a referência do arquivo; os bytes continuam no
ComfyUI e são buscados pela ponte.

**Atalhos:** `Ctrl+Enter` gerar · `Ctrl+S` exportar · `Esc` interromper ·
`F9` galeria · `Ctrl+roda` zoom.

## O que vem a seguir

- **img2img e inpainting** — o `ComfyClient.upload()` já existe para isso.
- **Recorte, rotação e camadas** no canvas.
- **Fluxos adicionais** — as referências em `comfyuiReferences/` já estão no
  formato de API e todos os seus nós existem no servidor: personagem
  consistente (VNCCS, 3 etapas), quadrinhos (Aurel Manea), vídeo (MiniMax
  i2v) e música (ACE-step). Cada um é uma aba ou um app irmão.
- **Ollama** — a ponte `/api/ollama/*` já está de pé para melhorar descrições
  a partir de um texto curto.
