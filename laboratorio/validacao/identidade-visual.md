# Identidade visual Tribo
- Biblioteca fixa em web/app/paje/icons/system, 90 SVGs, origin metadata, LGPL-3; não há seletor de tema.
- Saci usa biblioteca para pastas e MIME, preservando thumbnails reais.
- Dock com quatro posições, alinhamento, tamanho, grupos de aplicativos e fixação via clique direito, ocultação e ampliação opcionais, downloads e lixeira.
- Testado na VM em tempo real: Dock central e lateral esquerda; ícones de pastas e abertura do Saci.
- Boot: configuração VBE/EFI e splash VT PNG RGBA incluída no builder; mantém menu de recuperação nativo. F1/Esc customizado e animação contínua ainda não validados.
- IDE reservada à etapa posterior à validação visual/boot.

- Barra superior global mostra ícone e nome do aplicativo em foco; molduras sem título central. Teste visual via hot reload: Loja, Saci e Terminal, sem reiniciar a VM.

- Tema inicial escuro no instalador, backend, desktop e loja; tema claro continua opcional.
- Boot da ISO de identidade visual chegou ao instalador em kiosk sem alterar disco. Menu de recuperação em texto funcionou; splash ainda não apareceu no QEMU. Disco original reiniciado com sucesso.

- Lixeira: SVG original metálico, substitui Breeze no caminho canônico; validada visualmente no Dock via hot reload.

- Barra superior: nome do app em foco substitui Tribo, menu contextual registrado (Loja, Saci, Discos), controles e relógio na direita, relevo central independente. Loja Componentes e Saci Nova aba acionados na VM. Câmera abre painel real; indicadores monitoram trilhas vivas do contexto web do Pajé, não todos os processos do FreeBSD.
- Dock em perspectiva usa azul e âmbar e contém apenas lançador, apps e atalhos de arquivos.

## Validação da ponte gráfica — 10/12/2026
- Atualizados na VM existente: ponte.py, terminal_web.py, viewer.html e cliente/js/Client.js; SHA-256 no convidado idêntico ao código-fonte.
- Boot normal pelo disco original; nenhuma formatação ou nova ISO.
- Firefox aberto pelo Dock e segunda janela aberta pelo menu Nova janela. Nas 30 capturas periódicas, não apareceu a interface técnica WebSocket; carregamento indicado no Dock.
- Processos das duas janelas com perfis independentes do perfil de kiosk. Navegação em example.com confirmada na segunda janela.
- As duas janelas foram fechadas sucessivamente. A primeira permaneceu ao fechar a segunda. O processo Firefox do kiosk (PID 1652) e a ponte (PID 1653) permaneceram ativos, sem processos Xpra residuais.
