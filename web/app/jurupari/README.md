# Jurupari — Painel de Controle do Pajé OS

Jurupari é o legislador: nas histórias do Amazonas, aquele que traz as regras
da casa. É o nome certo para o app que decide como a máquina se comporta —
que placa fala, que tela mostra, quem responde por cada papel da inteligência
artificial.

Cinco seções, e um princípio comum: **nada aqui é decorativo**. Cada número
foi medido no sistema no instante em que apareceu, e cada controle mexe no
sistema de verdade.

## Como executar

```bash
pip install fastapi uvicorn httpx psutil
uvicorn backend.main:app --reload --port 8000
# http://localhost:8000/Jurupari/index.html
```

O backend é requisito: é ele que fala com o `pactl`, o `xrandr`, o `nmcli` e o
banco. Sem ele, as seções dizem que estão sem dados em vez de inventar uma
lista de dispositivos.

## As seções

| | |
|---|---|
| **Visão geral** | processador, memória, disco, som, tela, rede e os papéis da IA — relido a cada 4 s |
| **Áudio** | saídas, entradas, volume, mudo e qual é o padrão — pelo PipeWire |
| **Tela e câmeras** | resolução e taxa por monitor, mais os dispositivos de vídeo do kernel |
| **Rede** | placas, endereços, DNS, wi-fi e as pontes virtuais do Docker, separadas |
| **Inteligência artificial** | o catálogo de serviços, quem atende cada papel, e a API de cada um |

As teclas `1`–`5` percorrem as seções; `F5` relê a que está à vista.

## Por que um banco de dados

O sistema não tem *um* serviço de IA: tem uma família deles — voz, escuta,
conversa, imagem —, e mais de uma implementação disputando o mesmo papel. O
Kokoro e o OmniVoice falam a mesma API e ambos sabem falar; escolher entre eles
é uma decisão, não uma constante.

O que precisa ser guardado, então, não é um endereço: é um catálogo, mais a
escolha de quem atende cada papel, mais as opções de cada escolha. Isso é uma
tabela. Em arquivo plano viraria um emaranhado de chaves aninhadas que ninguém
consulta sem reler o código.

O banco é SQLite, em `~/.config/paje/paje.db`, com três tabelas: `services`
(o catálogo), `capabilities` (quem atende cada papel) e `settings`.

**Fora do projeto, de propósito.** Guardar ajuste de usuário dentro da pasta faz
um servidor de desenvolvimento que a vigia recarregar a página a cada
gravação — e o painel se fecha na cara de quem acabou de usá-lo. Isso foi
medido, não suposto.

## A escolha vale em todo lugar

Trocar a voz aqui troca a voz do agente do desktop na próxima fala. Trocar o
modelo aqui troca o modelo com que o agente pensa. Nenhum reinício, nenhuma
linha de código:

```
Jurupari → banco → /api/voice/speak  → Kokoro fala
                 → /api/ollama/*     → o modelo escolhido responde
                 → /api/voice/transcribe → King-Whisper ouve
```

É o que separa um painel de configuração de uma tela de configurações: aqui a
escolha tem consequência no resto do sistema.

## O painel lê a API dos serviços

Os serviços de IA desta casa são FastAPI, e FastAPI publica `/openapi.json`.
Então o botão **ver API** não mostra uma lista escrita à mão — ele pergunta ao
serviço o que ele sabe fazer, e fica sabendo na hora em que a API muda. Quem
não publica (Ollama, ComfyUI) diz que não publica, em vez de aparecer vazio.

É pelo mesmo caminho que o painel descobre onde o Whisper recebe áudio: a rota
de transcrição é a que termina em `/transcribe`, e a descoberta fica guardada.

## Estrutura

```
Jurupari/
├── index.html
├── css/
│   ├── jurupari.css        entrada e tokens
│   ├── shell.css           janela, barra lateral e rodapé
│   ├── panes.css           o quadro comum das seções
│   └── widgets.css         medidores, dispositivos, tabelas de rotas
└── js/
    ├── jurupari.js         acha o backend e troca de seção
    ├── services/
    │   ├── Machine.js      áudio, tela, câmeras e rede
    │   └── Catalog.js      serviços de IA e papéis
    └── components/
        ├── JurupariMark.js       a máscara no anel de marcações
        ├── JurupariTitlebar.js
        ├── JurupariSidebar.js
        ├── JurupariStatusbar.js
        ├── JurupariPane.js       base: ativar, reler, mostrar erro
        ├── PaneOverview.js
        ├── PaneAudio.js
        ├── PaneDisplay.js
        ├── PaneNetwork.js
        └── PaneAI.js
```

## O canal ao vivo

O catálogo diz quem existe. O canal diz o que está acontecendo — e essa
segunda pergunta não se responde com sondagem: quando a resposta chega, já é
passado.

O backend mantém uma ligação com o `ws` do ComfyUI e reparte para cada
navegador por `/api/events`. Na seção de IA, uma faixa fixa no rodapé mostra o
nó em execução e o passo (7 de 12) no instante em que acontece; na barra de
estado, o sinal diz se o canal está de pé e com quais serviços.

Medido numa geração real de 12 passos: a barra andou de 1/12 a 12/12
acompanhando o sampler, sem uma única requisição HTTP no meio.

## Três cuidados que valem a leitura

**Só a seção à vista lê a máquina.** Um painel de controle que consulta o
sistema inteiro o tempo todo vira parte do problema que ele mede.

**Escrita é validada contra a leitura.** Só se troca para um modo de vídeo que
o `xrandr` listou, só se ativa uma saída que o `pactl` mostrou. Trocar para um
modo inventado é a forma clássica de ficar com a tela preta e sem como voltar.

**Nada passa por shell.** Todo comando é uma lista de argumentos — nome de
dispositivo é dado de usuário e não vira linha de comando.

## O que vem a seguir

- **Perfis de áudio** (`pactl set-card-profile`) — trocar entre fone e alto-falante
  na mesma placa, hoje só visível pela porta ativa.
- **Conectar a uma rede sem fio** — a lista já aparece; falta a senha e o
  `nmcli device wifi connect`.
- **Arranjo de múltiplos monitores** — posição e monitor primário, além da
  resolução.
- **Transcrição contínua no painel** — o King-Whisper e o Vox aceitam áudio por
  `ws://…/stream` e devolvem texto parcial enquanto se fala. O agente do
  desktop já grava e transcreve; falta o texto aparecer letra a letra.
- **Progresso de download de modelo** — o King-Whisper publica
  `/models/status`; hoje é sondagem, podia ser evento.
