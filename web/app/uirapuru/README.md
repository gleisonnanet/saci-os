# Uirapuru — Player de Música do Pajé OS

O pássaro que canta. Player de música construído como os demais apps do Pajé
OS: Web Components sobre o design system **Pajé UI**, sem framework. Esta etapa
é **visual** — a interface está completa sobre um catálogo em `localStorage`,
aguardando o backend.

## Como executar

Módulos ES exigem um servidor HTTP. A partir da **raiz do repositório**
(`kingLinux/`), porque o app referencia `paje-ui/` e `paje-branding/`:

```bash
python3 -m http.server 8777
# http://localhost:8777/UirapuruPlayer/index.html
```

## Estrutura

```
UirapuruPlayer/
├── index.html
├── image/logo/          marca gerada (variantes em variants/)
├── css/
│   ├── uirapuru.css     entrada, tokens e capas
│   ├── shell.css        janela, barra de título, barra lateral
│   ├── views.css        início, busca, biblioteca, álbum, faixas
│   └── player.css       barra do player e painel de reprodução
└── js/
    ├── uirapuru.js              orquestrador: reprodução, atalhos, layout
    ├── services/
    │   ├── MusicLibrary.js      catálogo (assíncrono, driver trocável)
    │   ├── PlayerEngine.js      fila, transporte, MediaSession
    │   ├── UirapuruState.js     rota e preferências persistidas
    │   └── Covers.js            capa real ou desenhada pela semente
    └── components/
        ├── UirapuruMark.js      marca (PNG, com SVG de reserva)
        ├── UirapuruTitlebar.js  navegação e busca
        ├── UirapuruSidebar.js   navegação, curtidas e playlists
        ├── UirapuruView.js      todas as telas
        ├── UirapuruPlayerBar.js barra persistente do rodapé
        └── UirapuruNowPlaying.js capa grande e fila
```

## Recursos

Início com continuação e mais tocadas · busca por faixa, álbum e artista ·
biblioteca em grade ou lista · telas de álbum, artista e playlist · curtidas ·
fila com reordenação por clique · aleatório e repetição (tudo/uma) ·
barra persistente com progresso arrastável · painel de reprodução com capa
grande · capas geradas para álbuns sem arte · temas claro e escuro.

**Atalhos:** `Espaço` tocar/pausar · `←`/`→` ±5 s · `Ctrl+←`/`Ctrl+→` faixa ·
`↑`/`↓` volume · `S` aleatório · `R` repetição · `M` mudo · `Ctrl+F` buscar ·
`F7` painel de reprodução · `F9` barra lateral.

## Integração com o Pajé OS

- **Design system compartilhado** — `paje-ui`, incluindo `<paje-symbol>` e
  `paje-ui/js/core/format.js`.
- **Teclas multimídia e painel do sistema** — o `PlayerEngine` publica a faixa
  no `MediaSession`, com metadados, capa e ações de tocar/pausar/avançar.
- **Player global** — a barra do rodapé é um componente independente da tela
  atual; o mesmo motor pode ser controlado por outro processo do Pajé OS.

## Conectar ao backend

`MusicLibrary` é uma fachada assíncrona sobre um driver. Troque a última linha
do arquivo por `new MusicLibrary(new HttpLibraryDriver('http://localhost:8000/api/music'))`
e implemente os endpoints correspondentes. O `PlayerEngine` já escolhe o
transporte real (`<audio>`) assim que a faixa tiver o campo `src`.
