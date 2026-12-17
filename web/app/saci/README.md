# Saci Arquivos

A loja registra a interface e o domínio FastAPI ao instalar ou vincular a pasta. O módulo trabalha no diretório pajeWorkspace da conta local (~/pajeWorkspace). A API expõe `home`, `pastas`, `item`, `conteudo` e `operacoes` sob `/api/apps/saci/`.

## Como executar

Na Loja Saci, escolha **Vincular pasta** e **Abrir da pasta**. Para usar uma cópia instalada, escolha **Instalar** ou **Atualizar** e abra essa cópia. Os comandos de criação, renomeação, cópia, movimentação, lixeira e restauração atuam sobre arquivos reais. A prévia abre texto UTF-8 e imagens PNG, JPEG e GIF de até 3 MiB.

## Estrutura

```
saci/
├── index.html
├── css/
│   ├── saci.css        entrada + tokens locais e tema
│   ├── shell.css       janela, barra de título, abas, ferramentas, rodapé
│   ├── sidebar.css     locais, árvore, armazenamento
│   ├── panes.css       ícones, lista, detalhes, seleção, laço
│   ├── preview.css     painel de detalhes
│   ├── terminal.css    terminal integrado
│   └── overlays.css    menu de contexto, diálogos, visualizador, atalhos
└── js/
    ├── saci.js                 orquestrador: abas, histórico, operações, atalhos
    ├── services/
    │   ├── WorkspaceFS.js      acesso ao sistema de arquivos (assíncrono)
    │   ├── SaciState.js        preferências reativas e persistidas
    │   ├── FileIcons.js        extensão → ícone, tipo e cor
    │   ├── ProjectTypes.js     reconhecimento de projetos pelos arquivos-marco
    │   └── Formatters.js       bytes, datas e plurais em pt-BR
    └── components/
        ├── SaciIcon.js         símbolos SVG da interface
        ├── SaciTitlebar.js     identidade, abas, controles de janela
        ├── SaciToolbar.js      navegação, caminho, busca, exibição
        ├── SaciSidebar.js      locais, árvore, lixeira, armazenamento
        ├── SaciFilePane.js     painel de arquivos (usado duas vezes no split)
        ├── SaciPreviewPanel.js detalhes do item selecionado
        ├── SaciCoverFlow.js     carrossel de capas da pré-visualização
        ├── SaciStatusBar.js    contagens, transferência, zoom
        ├── SaciTerminal.js     shell integrado sobre o mesmo WorkspaceFS
        ├── SaciContextMenu.js  menu de contexto reutilizável
        ├── SaciDialog.js       prompt e confirmação
        ├── SaciViewer.js       visualizador de imagens, texto e código
        └── SaciShortcuts.js    mapa de atalhos (F1)
```

### Dois conjuntos de ícones, de propósito

- `<saci-icon>` — símbolos SVG em traço, para o **cromo** da interface (botões,
  menus, barra lateral). Precisam ser nítidos a 14–18px e seguir `currentColor`.
- `<paje-icon>` — os ícones ilustrados gerados em `paje-branding`, para o
  **conteúdo** (arquivos, pastas e tipos), onde o traço tribal aparece grande.
  O componente escolhe automaticamente a resolução (32→512) mais próxima do
  tamanho pedido.

## Recursos da interface

Abas · tela dividida (Dolphin) · quatro modos de exibição (ícones, lista,
detalhes e colunas no estilo Finder) ·
ordenação por coluna · busca recursiva · seleção múltipla com laço ·
arrastar-e-soltar (painel, árvore, migalhas e lixeira) · menu de contexto ·
área de transferência (copiar, recortar, colar, duplicar) · lixeira com
restauração · favoritos · recentes · arquivos ocultos · terminal integrado ·
painel de detalhes com carrossel de capas · reconhecimento de projetos ·
visualizador · temas claro e escuro · atalhos de teclado (F1).

### Visão em colunas

`Ctrl+4` mostra um nível da hierarquia por coluna, da raiz até a pasta atual.
Um clique numa pasta revela a próxima coluna; clicar numa coluna anterior recua
o painel até aquele nível. A última coluna é a listagem corrente, então herda
seleção múltipla, arrastar-e-soltar e menu de contexto dos outros modos, e a
trilha de caminho, a árvore lateral e o terminal acompanham a navegação.
Buscas e locais virtuais (Lixeira, Favoritos, Recentes) não têm hierarquia e
recaem na lista.

### Reconhecimento de projetos

O `WorkspaceFS` devolve, em cada pasta, a lista `markers` com os arquivos que
identificam um projeto (`package.json`, `.venv`, `Cargo.toml`, `.git`…), e o
`ProjectTypes.js` traduz isso em tipo, cor e comando de execução. As pastas
ganham um selo colorido nas listagens, e o painel de detalhes mostra um cartão
com os marcos encontrados e o comando correspondente — `npm run dev`,
`python main.py` ou um servidor estático para pastas com `index.html` sem
`package.json`. A execução em si depende do backend.

### O carrossel de capas

A pré-visualização trata todo arquivo como um disco: a capa ocupa um quadro
quadrado, e a própria imagem — desfocada — ilumina o fundo. Quando o item
selecionado é uma imagem, as demais imagens da listagem entram no carrossel
(`<saci-cover-flow>`), navegável por setas, pontos, teclado ou arrasto; trocar
de capa move a seleção no painel de arquivos, então metadados, rodapé e destaque
permanecem sincronizados. Arquivos sem arte própria recebem uma capa gerada,
tingida pela cor da família do tipo.

