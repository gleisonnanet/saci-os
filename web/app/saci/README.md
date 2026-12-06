# Saci — Gerenciador de Arquivos do Pajé OS

Aplicação web nativa (Web Components, sem framework) construída sobre o design
system **Pajé UI**. Esta etapa é **visual**: toda a interface está pronta e
funcional sobre um sandbox em `localStorage`, aguardando o backend real.

## Como executar

O app usa módulos ES, então precisa de um servidor HTTP (abrir por `file://`
não funciona). A partir da **raiz do repositório** (`kingLinux/`), porque o Saci
referencia `paje-ui/`, `paje-branding/` e `marca/`:

```bash
python3 -m http.server 8777
# depois abra http://localhost:8777/saci/index.html
```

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

## Conectar ao backend

`WorkspaceFS` é uma fachada assíncrona sobre um *driver*. Hoje o driver é
`LocalStorageDriver`; o contrato para o backend está em `HttpDriver`
(`js/services/WorkspaceFS.js`). Nenhum componente da interface fala com o
`localStorage` — todos passam pela fachada, cujos métodos já retornam
`Promise`:

| Método | Uso |
| --- | --- |
| `list(path, options)` | conteúdo de uma pasta, já ordenado e filtrado |
| `stat(path)` / `read(path)` | metadados e conteúdo de um item |
| `mkdir` / `createFile` / `writeFile` | criação e escrita |
| `rename` / `move` / `copy` | reorganização |
| `trash` / `restore` / `remove` / `emptyTrash` | lixeira |
| `search` / `starred` / `recent` | consultas |
| `usage` / `trashCount` | estatísticas do rodapé e da barra lateral |

Além dos campos por entrada, a listagem de pastas precisa trazer `markers` — os
nomes de `PROJECT_MARKERS` presentes entre os filhos. Calcular isso no servidor
evita uma requisição por pasta só para descobrir o tipo de projeto.

> O sandbox é versionado (`FS_VERSION`). Ao subir a versão, o conteúdo de
> exemplo é recriado e as alterações locais do navegador são descartadas.

Para migrar, implemente esses endpoints em `backend/main.py` (FastAPI) e troque
a última linha do arquivo:

```js
export const workspaceFS = new WorkspaceFS(new HttpDriver('http://localhost:8000/api/fs'));
```

O formato de entrada esperado pela interface é:

```js
{
  name, path, parent, type: 'dir' | 'file',
  size,          // bytes
  childCount,    // pastas
  mtime,         // ISO 8601
  hidden, starred, content, src, dimensions, duration,
  markers,       // pastas: nomes de PROJECT_MARKERS entre os filhos
  permissions, owner
}
```
