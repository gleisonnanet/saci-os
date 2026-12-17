# Validação de instalação e preservação da home — 10/12/2026

Ambiente: QEMU UEFI, disco de teste único de 64 GiB, com GPT, ESP FAT32, UFS para o sistema e ZFS para /home.

## Arquivos de prova

- `/home/gleison/Workspace/Documents/tribo-preserve.txt`: SHA-256 `58dc4f8a32817683d8bd01b90116a86770a4582bbc5b0740065cd798d99875fe`.
- `/home/gleison/system/.tribo-preserve`: SHA-256 inicial `4b59040bb5eff2314a239d723933923d963e755c1e2a02bd38e1aa3f0b2393c4`.
- Após o teste de limpeza seletiva, o segundo arquivo foi criado novamente para a prova do apagamento completo.

## Resultado

| Plano confirmado no instalador | Workspace | system | Resultado |
| --- | --- | --- | --- |
| Manter arquivos do usuário + System ligado | SHA-256 original | SHA-256 original | Instalação concluída, boot pelo disco |
| Manter arquivos do usuário + System desligado | SHA-256 original | Arquivo de prova ausente; diretório recriado | Instalação concluída, boot pelo disco |
| Apagar disco inteiro | Arquivo de prova ausente | Arquivo de prova ausente; diretório recriado | Instalação concluída, boot pelo disco |

Capturas: `preservation-seed.png`, `preserve-both-hashes.png`, `preserve-workspace-hash.png`, `erase-existing-verification.png`, `preserve-single-toggle-real.png`.

A interface final tem duas opções principais e **um único toggle** para preservar configurações. O Workspace é preservado automaticamente ao escolher manter arquivos do usuário. A confirmação de cada plano é verificada também na API. A partição existente e sua montagem são conferidas antes de reformatar o sistema; somente o diretório técnico confirmado é substituído, com quarentena temporária para recuperação de erros. Na limpeza seletiva, a propriedade LZ4 de Documents continuou ativa.

A formatação completa é lógica e não equivale a sanitização forense do dispositivo. O instalador atual restringe operações ao disco virtual explicitamente identificado de laboratório. Os testes não atestam compatibilidade universal com hardware físico ou tolerância a quedas de energia.

## Boot final

A mídia final incorpora o modo silencioso no carregador UEFI e captura a saída normal dos serviços. O terminal gráfico ttyv0 foi reservado ao Xorg, mantendo os demais consoles disponíveis. Os ajustes finais do carregador foram também aplicados ao disco já testado, sem formatá-lo novamente.
No último boot direto do disco, o menu gráfico apareceu, seguido do splash estático e, depois, da animação. O desktop e a Loja apareceram aproximadamente 19 segundos após a abertura da VM. Os quadros amostrados não exibiram mensagens normais do carregador, kernel, serviços ou prompt de login após o início do menu. Resta um intervalo preto de aproximadamente 2,4 s durante a troca de framebuffer para Xorg. O firmware/monitor pode apresentar sua própria tela inicial. BIOS legada conserva o caminho de recuperação textual nativo do FreeBSD.
Captura: `final-quiet-no-getty-timeline.jpg`.
