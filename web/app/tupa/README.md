# Tupã — Correio do Pajé OS

O trovão: a voz que atravessa a distância e anuncia. Gestor de e-mails na linha
de **Outlook** e **Thunderbird**, construído como os demais apps do Pajé OS —
Web Components sobre o design system **Pajé UI**, sem framework.

## Como executar

```bash
# a partir da raiz do repositório (kingLinux/)
python3 -m http.server 8777
# http://localhost:8777/TupãMail/index.html
```

## Estrutura

```
TupãMail/
├── index.html
├── image/logo/          marca gerada (variantes em variants/)
├── css/
│   ├── tupa.css         entrada, tokens, avatares e marcadores
│   ├── shell.css        janela, barras e barra lateral
│   ├── list.css         lista de conversas
│   ├── reader.css       painel de leitura
│   └── compose.css      janela de composição
└── js/
    ├── tupa.js                  orquestrador: ações, atalhos, layout
    ├── services/
    │   ├── MailStore.js         contas, pastas, conversas (assíncrono)
    │   ├── TupaState.js         rota, seleção e preferências
    │   └── MailFormat.js        datas, avatares, anexos, corpo
    └── components/
        ├── TupaMark.js
        ├── TupaToolbar.js       identidade, busca, ações e exibição
        ├── TupaSidebar.js       contas, pastas e marcadores
        ├── TupaMessageList.js   conversas agrupadas por data
        ├── TupaReader.js        conversa aberta
        └── TupaCompose.js       nova, resposta e encaminhamento
```

## Recursos

**Contas e pastas** — duas contas com caixa unificada, as seis pastas de
sistema (entrada, rascunhos, enviados, arquivo, spam, lixeira) e contagem de
não lidas por pasta.

**Conversas** — mensagens agrupadas por assunto, com o número de mensagens na
linha; agrupamento por data (hoje, ontem, esta semana); avatar com cor estável
derivada do endereço; marcadores coloridos; indicador de importante e de anexo.

**Leitura** — a conversa inteira em ordem, com as anteriores recolhidas;
cabeçalhos completos (de, para, cc, data); anexos com tipo e tamanho;
responder, responder a todos e encaminhar já com assunto e destinatários
preenchidos e o texto original citado.

**Ações** — arquivar, excluir, marcar como spam, ler/não ler, estrela e
marcadores, valendo para a seleção múltipla ou para a conversa aberta.

**Exibição** — painel de leitura à direita, abaixo ou desligado; densidade
confortável ou compacta; agrupamento por conversa; filtros rápidos (não lidas,
com estrela, importantes, com anexo); busca que atravessa as pastas.

**Atalhos:** `C` escrever · `A` arquivar · `Delete` excluir · `R`/`U` marcar
lida/não lida · `S` estrela · `J`/`K` foco na lista · `↑`/`↓` percorrer ·
`Ctrl+F` buscar · `Ctrl+Enter` enviar · `F5` receber · `F9` barra lateral ·
`Esc` limpar seleção.

## Conectar ao backend

`MailStore` é uma fachada assíncrona sobre um driver. Troque a última linha do
arquivo por `new MailStore(new HttpMailDriver('http://localhost:8000/api/mail'))`
e implemente os endpoints. Do lado do backend (FastAPI) ficam IMAP para leitura
e sincronização, SMTP para envio, e a extração de anexos.

O que hoje é simulado e passa a ser real com o backend: receber mensagens
(`F5`), anexar arquivos (virá do Saci), baixar anexos e a persistência fora do
navegador.
