# Curupira — Navegador do Pajé OS

O guardião das trilhas da mata, de pés virados: quem segue seus rastros vai
para o lado errado. Daí o nome — navegar e, quando convém, não deixar rastro.

## Como executar

```bash
# a partir da raiz do repositório (kingLinux/)
python3 -m http.server 8777
# http://localhost:8777/CurupiraBrowser/index.html
```

## O que este navegador realmente alcança

Ele roda dentro de um navegador, e isso define três territórios distintos —
vale ser preciso sobre cada um:

**Páginas internas (`paje://…`)** — componentes do próprio app: nova aba,
histórico, favoritos, busca, configurações e sobre. Instantâneas.

**Aplicações do Pajé OS** — servidas da mesma origem. Aqui o Curupira se
comporta como um navegador de verdade: lê o título do documento, acompanha a
navegação feita por dentro da página (clicar num link ali atualiza a barra de
endereço e o histórico da aba), busca no texto com destaque, e inspeciona o
documento (elementos, títulos, links, imagens, folhas de estilo, scripts).

**A web aberta** — entra numa moldura. Funciona em sites que permitem; muitos
recusam via `X-Frame-Options` ou `frame-ancestors`.

### Um limite que não dá para contornar daqui

O navegador **não informa à página de cima** se uma moldura foi recusada. Foi
medido, não suposto: um site que carregou e um que foi bloqueado produzem
exatamente os mesmos sinais — evento `load` dispara, `contentDocument` vem
`null`, `location` lança `SecurityError`. Esconder essa diferença é
deliberado, senão viraria um canal de sondagem.

Por isso o Curupira **não finge detectar**. Ele avisa antes que sites externos
podem recusar, e mantém "abrir fora do Pajé OS" sempre à mão. Quem poderá
saber de fato é o backend, lendo os cabeçalhos antes de abrir — ou servindo a
página por um proxy.

## Estrutura

```
CurupiraBrowser/
├── index.html
├── image/logo/
├── css/
│   ├── curupira.css     entrada, tokens e peças comuns
│   ├── shell.css        abas, barra de endereço, favoritos, menu
│   ├── viewport.css     conteúdo, busca na página, painel de informações
│   └── pages.css        páginas internas
└── js/
    ├── curupira.js              orquestrador e atalhos
    ├── services/
    │   ├── Sites.js             catálogo, esquema paje:// e leitura de endereços
    │   ├── BrowserStore.js      histórico, favoritos e configurações
    │   ├── TabManager.js        abas e pilha de navegação por aba
    │   └── CurupiraState.js     preferências da janela
    └── components/
        ├── CurupiraMark.js
        ├── CurupiraTabs.js      tira de abas
        ├── CurupiraToolbar.js   navegação, endereço com sugestões, favoritos
        ├── CurupiraViewport.js  moldura, estados, busca na página, inspeção
        └── CurupiraPage.js      páginas internas
```

## Recursos

Abas com título e estado de carregamento · pilha de voltar/avançar por aba ·
barra de endereço que distingue endereço de termo, com sugestões vindas das
aplicações, favoritos e histórico · selo de origem (interna, aplicação, web) ·
barra de favoritos · busca local em `paje://busca` · histórico com remoção
individual · busca na página com destaque e navegação entre ocorrências ·
painel de informações do documento · zoom por aba · **trilha apagada** (aba
cuja navegação não entra no histórico) · temas claro e escuro.

**Atalhos:** `Ctrl+T` nova aba · `Ctrl+Shift+N` trilha apagada · `Ctrl+W`
fechar · `Ctrl+Tab` alternar · `Ctrl+L` endereço · `Ctrl+F` buscar na página ·
`Ctrl+D` favoritar · `Ctrl+B` barra de favoritos · `Ctrl+H` histórico ·
`Ctrl±/0` zoom · `Alt+←/→` voltar/avançar · `F5` recarregar.

## Sobre o sandbox da moldura

O `sandbox` do `<iframe>` é deliberado e está comentado no código: sem
`allow-top-navigation`, um site embutido não consegue arrastar a janela do
Pajé OS para fora. `allow-same-origin` não concede nada a conteúdo externo (a
origem vem da URL) e é necessário para que as aplicações do sistema funcionem.

## Conectar ao backend

`BrowserStore` é uma fachada sobre um driver, como nos demais apps. Com o
backend entram: leitura de cabeçalhos antes de abrir (para saber de antemão se
o site aceita moldura), proxy de páginas, perfis, extensões, downloads e
bloqueio real de rastreadores — este último é o que faria jus ao personagem.
