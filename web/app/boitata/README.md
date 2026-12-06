# Boitatá — Player de Vídeo do Pajé OS

A cobra de fogo. Player de vídeo no espírito do **VLC**: transporte completo,
lista de reprodução e — o que o distingue de um reprodutor simples — os
**painéis administrativos**. Mesma arquitetura dos demais apps do Pajé OS.

## Como executar

```bash
# a partir da raiz do repositório (kingLinux/)
python3 -m http.server 8777
# http://localhost:8777/BoitatáPlayer/index.html
```

## Estrutura

```
BoitatáPlayer/
├── index.html
├── image/logo/
├── css/
│   ├── boitata.css      entrada, tokens e botões comuns
│   ├── shell.css        janela, barra de menus e lista de reprodução
│   ├── stage.css        palco de vídeo e transporte
│   └── panels.css       painéis administrativos
└── js/
    ├── boitata.js               orquestrador: atalhos, tela cheia, layout
    ├── services/
    │   ├── MediaLibrary.js      mídias e metadados técnicos
    │   ├── PlaybackEngine.js    transporte, capítulos, laço A→B, telemetria
    │   └── BoitataState.js      painéis, equalizador e ajustes de imagem
    └── components/
        ├── BoitataMark.js
        ├── BoitataMenuBar.js    Mídia, Reprodução, Áudio, Vídeo, Legenda, Ferramentas
        ├── BoitataStage.js      vídeo, legenda, OSD e controles
        ├── BoitataPlaylist.js
        └── BoitataPanels.js     o dock administrativo
```

## Painéis administrativos

| Painel | O que traz |
| --- | --- |
| **Informações** | contêiner, codecs de vídeo e áudio, resolução, taxa de quadros e de bits, amostragem, capítulos navegáveis |
| **Estatísticas** | bytes lidos, taxa de entrada, preenchimento de buffer, blocos decodificados, quadros exibidos e perdidos — atualizando ao vivo durante a reprodução |
| **Equalizador** | 10 bandas (60 Hz a 16 kHz) mais pré-amplificação, seis predefinições e modo personalizado |
| **Efeitos** | brilho, contraste, saturação, matiz e gama — **aplicados ao quadro na hora**, via filtros CSS — e modo de desentrelaçamento |
| **Sincronia** | atraso de áudio e de legenda em passos de 50 ms, e seleção de trilhas |

## Transporte

Reproduzir/pausar, parar, anterior/próximo, quadro a quadro, velocidade de
0,5× a 2×, aleatório, repetição, volume até 125%, laço **A→B** marcado na
barra, marcas de capítulo na linha do tempo, legenda sobre o vídeo, OSD de
avisos e ocultação automática da interface com o vídeo em reprodução.

**Atalhos:** `Espaço` tocar/pausar · `S` parar · `←`/`→` ±10 s (com `Shift`,
±3 s) · `↑`/`↓` volume · `F` tela cheia · `M` mudo · `E` quadro a quadro ·
`L` laço A→B · `N`/`P` próxima/anterior · `Ctrl+I` informações ·
`Ctrl+L` lista · `Ctrl+P` painéis.

## O que depende do backend

A reprodução usa um transporte simulado e a telemetria é sintetizada — o
suficiente para exercitar a interface inteira. Com o backend (FastAPI +
`ffprobe`/`ffmpeg`), passam a ser reais: abertura de arquivos, pastas e fluxos
de rede, os metadados dos painéis, a telemetria, o processamento do
equalizador e a captura de quadro. Os pontos de troca são os drivers de
`MediaLibrary` e o `PlaybackEngine`.
