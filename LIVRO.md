# Do livro ao repositório

| Capítulo | O que fazer aqui |
| --- | --- |
| 1 — Por que construir a partir do FreeBSD? | `laboratorio/ver-apps-no-navegador.sh` para ver o Pajé antes de tudo. `laboratorio/baixar-freebsd.sh` baixa e confere a ISO, os conjuntos e o MANIFEST |
| 2 — Da ISO aos componentes | Leitura. Os conjuntos ficam em `$SACI_LAB/references/` |
| 3 — Instalação na VM | `laboratorio/criar-vm-trabalho.sh`: disco de 40 GiB e instalador do FreeBSD |
| 4 — Ambiente de trabalho (SSH) | `laboratorio/iniciar-vm-trabalho.sh` e, no host, `ssh -p 2222 USUARIO@127.0.0.1` |
| 5 — Pasta compartilhada | O mesmo script exporta `$SACI_LAB/shared` por 9P. Na VM, como root: `mount -t p9fs hostshare /mnt` |
| 6 — Transferência e sistema-base | Comandos do capítulo, executados na VM |
| 7 — Binários oficiais e a mídia | `midia/README.md` (o que entra na ISO), `instalador/`, `web/`, `builder/` |
| 8 — Instalando o Saci OS | `laboratorio/testar-iso-saci.sh CAMINHO/DA/saci.iso`: disco novo com o serial exigido pelo instalador |

`SACI_LAB` é a pasta do laboratório. Por padrão, é `../freebsd-minimal`, ao lado do clone, o mesmo layout usado no livro.

## O que o instalador grava hoje

O sistema instalado recebe a conta configurada no assistente, incluindo senha, grupos, UID, shell, classe de login, diretório pessoal, permissões e bloqueio. O instalador também aplica o nome do computador, idioma, teclado, fuso e tema. No disco vazio, cria a raiz UFS de 12 GiB e destina o restante a `/home`. Ao reinstalar sobre o particionamento Saci reconhecido, a opção de preservar arquivos reutiliza a partição de `/home`.
