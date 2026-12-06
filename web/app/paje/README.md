# Pajé Desktop — A concha do Pajé OS

O que segura o resto de pé. As aplicações do Pajé já existiam soltas, cada uma
na sua página; aqui elas passam a viver dentro de um sistema — com área de
trabalho, janelas, barra de tarefas e um menu que as conhece pelo nome.

E há dois jeitos de olhar para o mesmo sistema:

- **Modo desktop** — painel inferior, menu de aplicações por categoria e
  janelas, na linha do KDE.
- **Modo futurista** — um anel de categorias no centro da tela, cercado por
  telemetria real da máquina e pelo contexto vivo dos outros aplicativos.

Não são duas telas. São duas leituras da mesma sessão: as janelas, o registro
de aplicações e o estado são os mesmos, e trocar de modo (`F12`) não recarrega
nada — nem as aplicações abertas.

## Como executar

```bash
./run.sh          # na raiz do projeto: backend + quiosque
./run.sh --parar  # encerra
```

O `run.sh` sobe o backend e abre o desktop em modo quiosque, num perfil de
navegador próprio e com `WM_CLASS` próprio (`PajeOS`) — é assim que o Pajé vira
um ambiente independente em vez de um site aberto no navegador pessoal. Ele
também pausa o polybar enquanto o sistema está de pé, porque o Pajé traz painel
próprio.

Para desenvolver, sem tomar a tela:

```bash
./run.sh --sem-quiosque
# http://localhost:8000/app/PajeDesktop/index.html
```

O backend não é conveniência aqui, é requisito. Ele faz duas coisas de que a
concha depende:

1. **Serve tudo na mesma origem.** É isso que permite abrir as aplicações em
   quadros, ler o título real de cada documento e enxergar o estado que elas
   guardam — sem inventar um canal de comunicação entre elas.
2. **Mede a máquina.** O navegador não enxerga CPU, memória, disco, rede nem
   processos. Sem `/api/system`, o HUD seria enfeite.

Sem backend a página ainda abre e as janelas funcionam, mas o HUD mostra
*sem telemetria* — e diz isso, em vez de desenhar números inventados.

## Estrutura

```
PajeDesktop/
├── index.html
├── css/
│   ├── desktop.css             entrada e tokens
│   ├── surface.css             papel de parede, ícones e troca de modo
│   ├── windows.css             janelas
│   ├── panel.css               painel inferior e menu de aplicações
│   ├── radial.css              anéis de categorias e de aplicações
│   ├── hud.css                 telemetria, câmera, agente, voz e análise
│   ├── settings.css            painel de administração
│   └── embedded.css            injetada no quadro: veste a aplicação
├── agent/
│   └── avatar.vrm              a cara do agente (trocar é copiar por cima)
├── vendor/                     three.js e three-vrm, servidos daqui
└── js/
    ├── desktop.js              concha, temas, atalhos e ícones
    ├── services/
    │   ├── AppRegistry.js      catálogo de aplicações, categorias e programas
    │   ├── NativeApps.js       os programas da máquina e as janelas do i3
    │   ├── WindowManager.js    abrir, focar, mover, empilhar
    │   ├── SystemMonitor.js    telemetria, processos e fila do ComfyUI
    │   ├── ContextFeed.js      o que os outros aplicativos registraram
    │   ├── Agent.js            ouvir, pensar (Ollama) e falar (espeak-ng)
    │   └── DesktopState.js     modo, papel de parede e tema
    └── components/
        ├── PajeWindows.js      janelas (quadros que não se recarregam)
        ├── PajePanel.js        lançador, tarefas, bandeja e relógio
        ├── PajeLauncher.js     menu com categorias e busca
        ├── PajeRadial.js       anel giratório e anel de aplicações
        ├── PajeHud.js          a coluna da máquina e o arranjo do HUD
        ├── PajeCamera.js       câmera, com botão de ligar e desligar
        ├── PajeAgent.js        o avatar VRM desenhado com three.js
        ├── PajeVoice.js        console do agente: ouvir, falar, escrever
        ├── PajeAnalysis.js     a faixa de análise e seus atalhos
        └── PajeSettings.js     administração do sistema
```

## O HUD, por região

| | |
|---|---|
| **coluna esquerda** | processador, memória, rede e fila de processamento |
| **coluna direita** | câmera, o agente em VRM e o console de voz |
| **faixa inferior** | análise: disco, tarefas, e-mails, arquivos, gerações e músicas |

## O que é real

- **As janelas carregam as aplicações de verdade** — Saci, Iara, Tupã,
  Curupira, Uirapuru e Boitatá abrem dentro da concha, funcionando. O título
  da janela é lido do documento da aplicação, não do registro: o Saci mostra
  *"Saci — Gerenciador de Arquivos do Pajé OS"* porque é isso que ele diz ser.
- **Nenhuma janela é redesenhada em bloco.** Recriar o quadro recarregaria a
  aplicação a cada mudança de estado, então o `PajeWindows` mantém um elemento
  por janela e mexe só no que mudou. Minimizar esconde sem desmontar — a
  aplicação continua onde estava.
- **Programas da máquina abrem em janelas de verdade.** O menu lista o que está
  instalado (138 programas nesta máquina, lidos dos arquivos `.desktop`), e
  abrir um deles cria uma janela X gerenciada pelo i3 — não um quadro, não uma
  captura de tela. A página desenha a moldura e diz ao i3 onde a janela deve
  ficar; arrastar o quadro move a janela no mesmo gesto. Ver
  [softwares_nativos.md](../../softwares_nativos.md).
- **Uma moldura só.** Cada aplicação se desenha como janela inteira quando
  aberta sozinha — com recuo, cantos arredondados e os próprios botões de
  minimizar, maximizar e fechar. Dentro da concha ela já está numa janela, e
  manter as duas daria dois conjuntos de botões com estilos diferentes. A
  aplicação passa a ocupar o quadro inteiro; quem tem barra de título é o
  sistema.
- **A telemetria é medida.** CPU total e por núcleo, temperatura, memória,
  disco, taxa de rede e os processos mais pesados vêm do `psutil` pelo
  backend, a cada 1,5 s. Os gráficos guardam as últimas 60 leituras.
- **A fila é a fila, e ela anda na tela.** O painel *Processando* recebe o
  progresso do ComfyUI por WebSocket, pelo canal do backend: passo 7 de 12, no
  nó que está rodando, no instante em que acontece. A sondagem de quatro em
  quatro segundos virou rede de segurança; o ponto verde *ao vivo* diz quando o
  número é do agora e quando é do passado recente.
- **O contexto vem dos outros aplicativos.** Pessoas do Tupã, arquivos do
  Saci, gerações da Iara: a concha lê o estado que cada um guarda, porque
  todos dividem a mesma origem. Nada disso é semente de demonstração.
- **O osciloscópio é um analisador de áudio.** Sem fonte de som ele diz
  *sem sinal* e desenha uma linha reta, em vez de uma onda bonita e falsa. Com
  som, ele mostra duas fontes reais: o microfone enquanto o agente escuta e a
  voz dele enquanto responde.
- **A câmera liga e desliga de verdade.** Desligar encerra as trilhas do
  dispositivo, não esconde o quadro — numa câmera, luz acesa sem imagem na
  tela é defeito grave. Cada motivo de falha tem nome: sem dispositivo,
  permissão recusada, fora de https, ou não consegui abrir.
- **O agente é um VRM de verdade**, desenhado com three.js a partir de
  `agent/avatar.vrm`. Ele respira, pisca em intervalos irregulares e segue o
  ponteiro com o olhar. A boca não é animação combinada: abre no nível medido
  do áudio que está tocando, quadro a quadro — quando ele se cala, ela fecha
  porque o som caiu.
- **Conversa sem clicar.** Um clique abre a conversa; daí em diante quem fecha
  cada turno é a pausa. O nível do microfone é medido quadro a quadro e o
  limiar é relativo ao ruído do cômodo, medido continuamente enquanto ninguém
  fala — um limiar fixo funcionaria numa sala e falharia na outra. Fala de
  250 ms conta como fala; 900 ms de silêncio depois dela fecham o turno.
  Enquanto o agente pensa ou responde, o portão fecha: senão ele ouviria a
  própria voz pela caixa de som e responderia a si mesmo.
- **Ele pensa, fala e ouve pelos serviços da casa.** A pergunta vai ao Ollama
  com o estado real do sistema no contexto, então *"como está o processador?"*
  tem resposta medida. A voz sai do **Kokoro** (0,9 s por frase, voz `pf_dora`)
  e a escuta vai ao **King-Whisper** — os dois no servidor da casa, nada sai da
  rede local. Quem atende cada papel é escolhido no [Jurupari](../Jurupari),
  e o `espeak-ng` fica de reserva para quando não houver serviço de voz.
- **A faixa de análise mede o que mostra** e é atalho: clicar em *e-mails*
  abre o Tupã, em *disco* abre o Saci. A curva começa vazia e cresce — nada de
  preencher o passado com o valor de agora para o gráfico parecer cheio.

## Gestos e atalhos

| | |
|---|---|
| `F12` | alterna entre desktop e futurista |
| `Super` | abre e fecha o menu de aplicações |
| `Alt+Tab` | percorre as janelas abertas |
| `Ctrl+Alt+D` | minimiza tudo e mostra a área de trabalho |
| `Ctrl+,` | abre a administração do sistema |
| botão do microfone | abre e encerra a conversa contínua |
| — | ajustes de máquina e de serviços ficam no [Jurupari](../Jurupari) |
| `Esc` | fecha o menu; recolhe o leque; volta ao modo desktop |
| `←` `→` | percorre as categorias do anel |
| duplo clique no ícone | abre a aplicação |
| duplo clique na barra | maximiza a janela |
| botão direito na área de trabalho | troca o papel de parede |

A sessão também abre direto numa aplicação pelo endereço: `?app=saci`.

## Administração do sistema

`Ctrl+,`, ou a engrenagem na bandeja. Existe por um motivo prático: quando o
Ollama muda de endereço, a resposta não pode ser um 404 no console e uma tarde
de caça ao arquivo certo.

- **Serviços** — onde o desktop encontrou o backend, e onde o backend procura o
  Ollama e o ComfyUI, com o estado de cada um ao vivo. Endereço inválido é
  recusado com o motivo; endereço bom é guardado e testado na hora.
- **Agente** — modelo (a lista real do Ollama), voz, velocidade e tom, com um
  botão de ouvir, que é o único teste que vale.
- **Aparência** — tema, papel de parede e modo, aplicados na hora.

Cada ajuste mora onde faz sentido: os endereços de serviço ficam em
`~/.config/paje/settings.json`, do lado de quem fala com eles; tema, papel de
parede e modelo ficam neste navegador.

O arquivo fica **fora do projeto** de propósito. Guardá-lo dentro faz um
servidor de desenvolvimento que vigia a pasta — Live Server e parentes —
recarregar a página a cada ajuste salvo, e o painel se fecha na cara de quem
acabou de usá-lo. Foi medido: era exatamente isso que acontecia.

## Quando a página não vem do backend

Servido pelo backend, tudo é mesma origem e não há o que resolver. Mas em
desenvolvimento a página costuma vir de outro servidor (o Live Server do
editor, na 5500), e aí `/api/...` bate num servidor que só tem arquivos: 404
em tudo o que é medido.

Por isso o desktop **procura** o backend — na própria origem, depois em
`localhost:8000` e `localhost:8777` — e guarda o que respondeu. Para apontar à
mão: `?api=http://maquina:8000`, ou o campo *Backend* no painel de
administração.

A ponte também deixou de repassar os cabeçalhos `Sec-Fetch-*` do navegador:
eles descrevem o salto navegador → backend, e o ComfyUI trata `cross-site`
como ataque. Medido:

```
curl .../queue                                 → 200
curl -H "Sec-Fetch-Site: cross-site" .../queue  → 403
```

## Três decisões que definem a interface

**O anel gira, os rótulos não.** Escolher uma categoria gira o anel inteiro
até que ela pare no topo; cada rótulo desfaz a soma `ângulo + giro` para
continuar de pé. A rotação é o gesto; a abertura das aplicações é a
consequência.

**As aplicações crescem em círculo, nunca por cima umas das outras.** Elas
abrem num segundo anel, mais largo, e o desenho responde em três tempos: até
oito, o passo é o confortável e o anel vai abrindo; daí em diante a abertura
trava em 280° — quase a volta inteira, com folga embaixo para o painel de
áudio — e elas se aproximam; quando encostam, é o raio que cresce. Duas
vizinhas separadas por `FAN_PITCH` num círculo de raio *r* formam o ângulo
`2·asin(pitch / 2r)`, e é esse o limite. Medido com 2, 6, 12 e 20 aplicações:
nenhuma sobreposição, nada fora da tela.

**A aplicação é vestida pela concha, não adaptada uma a uma.** O quadro é da
mesma origem, então o `PajeWindows` injeta `css/embedded.css` no documento de
dentro e marca a raiz com `data-paje-embedded`. Os seletores são genéricos —
toda aplicação do Pajé nomeia a sua janela como `<prefixo>-app-window` e os
seus controles como `<prefixo>-window-controls` —, de modo que a regra vale
para as seis sem citar nenhuma pelo nome, e já vale para as que vierem.
Nenhuma aplicação precisou ser alterada.

## A conversa, por dentro

Medido de ponta a ponta, com fala real entrando pelo microfone:

```
pausa detectada          →  transcrição em 0,6 s   (King-Whisper)
resposta do modelo       →  1,4 a 6 s              (qwen2.5:1.5b)
voz                      →  2 s                    (Kokoro)
turno seguinte abre sozinho
```

Três ciclos seguidos, um clique só no começo. A gravação começa junto com o
turno, e não quando a fala é detectada: o detector precisa de alguns quadros
para ter certeza, e começar depois cortaria a primeira sílaba. O silêncio que
sobra na frente não atrapalha o Whisper, que tem detector próprio.

A barra fina sob o osciloscópio mostra o nível e, em traço, o limiar. Ver os
dois juntos explica sozinho por que o agente respondeu — ou por que não.

## O agente, por dentro

O avatar é um `.vrm` comum — `agent/avatar.vrm`, hoje o `AvatarSample_C` do
VRoid Project. Trocar é copiar outro arquivo por cima, ou arrastar um `.vrm`
sobre o painel (nesse caso vale só para a sessão).

As bibliotecas moram em `vendor/`: three.js 0.185 e three-vrm 3.5.5, servidos
do próprio projeto e resolvidos por um `importmap` no `index.html`. Um sistema
operacional não pede licença à internet para desenhar a própria cara.

O agente só acorda no modo futurista, e o laço de renderização para ao sair
dele: são 13 MB e uma GPU ocupada que não fazem falta a quem está usando as
janelas.

## O que vem a seguir

- **Janelas para aplicações que não são páginas.** Hoje cada janela é um
  quadro de mesma origem. Um terminal ou um programa nativo pediria outra
  ponte no backend.
- **Áreas de trabalho múltiplas** — o `WindowManager` já guarda tudo o que
  seria preciso para dividir as janelas em espaços.
- **Bandeja com notificações** — o `PajeToast` do design system já existe; o
  painel ainda não tem onde acumular o que passou.
- **Contexto que chega sozinho.** O HUD relê o estado dos outros aplicativos a
  cada 6 s. Com um canal no backend, eles poderiam avisar em vez de serem
  consultados.
- **O agente com as mãos.** Hoje ele descreve o sistema; podia abrir uma
  aplicação, procurar um arquivo no Saci ou enfileirar uma geração na Iara —
  o `WindowManager` e as pontes já estão de pé.
