# Mídia do Saci OS

## Como a ISO é gerada hoje

O `builder/` monta a ISO do Saci a partir de uma **ISO de quiosque de base**. Essa base é a `bootonly` oficial do FreeBSD 15.2-RC1 já acrescida de Xorg, Firefox e Python (veja `pacotes.txt`). Sobre ela, o builder grava os arquivos **deste repositório**:

| Origem no repositório | Destino na mídia |
| --- | --- |
| `instalador/api/main.py`, `paje_screen.py` | `/usr/local/share/saci-installer/` |
| `instalador/sistema/saci-xsession.sh` | `/usr/local/share/saci-installer/` |
| `web/` (Pajé e loja, sem os aplicativos de demonstração) | `/usr/local/share/saci-installer/ui/` |
| `instalador/sistema/saci-boot-kiosk.sh` | `/usr/local/sbin/saci-boot-kiosk.sh` |
| `instalador/sistema/saci-install-lab.sh` | `/usr/local/sbin/saci-install-lab` |
| `instalador/sistema/saci_kiosk` | `/etc/rc.d/saci_kiosk` |
| `instalador/sistema/70-paje-qemu.conf` | `/usr/local/etc/X11/xorg.conf.d/` |

O builder também remove da mídia qualquer `developer.pub` e o `__pycache__` herdados da base. `rc.conf.midia` e `loader.conf.midia` registram a configuração presente na base validada.

## Limite conhecido

A ISO de base ainda não é gerada por um script deste repositório. Ela foi produzida no laboratório do livro (Cap. 7) e tem cerca de 5,3 GB, acima do limite de 2 GiB por arquivo dos Releases do GitHub. **O próximo passo do projeto** é o script `gerar-base.sh`: partir da `bootonly` oficial, instalar os pacotes de `pacotes.txt` com `pkg` em uma árvore de staging e remontar a imagem com `release/amd64/mkisoimages.sh`. Até lá, quem não tem a ISO de base pode estudar e testar os apps com `laboratorio/ver-apps-no-navegador.sh`.

## Primeiro boot e Loja Saci

A instalação pelo CD continua offline. No primeiro boot pelo disco, o quiosque abre a Loja Saci. É possível ir direto para o desktop e reabrir a loja depois. O script de VM usa rede NAT com DHCP para acessar os repositórios.

A loja inclui uma cópia do [catálogo comunitário](https://github.com/gleisonnanet/saci-catalogo). **Atualizar catálogo** lê a edição publicada na branch main. Componentes selecionados são instalados a partir do repositório binário configurado no FreeBSD, com a senha da conta criada no instalador. FFmpeg e algumas bibliotecas de imagem já fazem parte das dependências da mídia de quiosque. A lista indica os pacotes registrados na máquina.

**Coleção de Ports** atualiza o índice de pacotes, instala Git e obtém a árvore em `/usr/ports`. No primeiro checkout escolhe o ramo trimestral mais recente. Checkouts existentes da origem oficial são atualizados no próprio ramo. Reserve espaço para o checkout. O log das operações fica em `/var/db/saci-loja/instalacao.log`. Após uma falha, a seleção pode ser reaplicada.

Os módulos gráficos são do FreeBSD e exigem compatibilidade com a GPU e o kernel instalados. O usuário escolhe separadamente o driver proprietário NVIDIA. O Linuxulator com Rocky Linux 9 atende binários Linux compatíveis em amd64. Regras para iniciar aplicativos da comunidade serão definidas numa versão posterior do catálogo.

Para usar o catálogo da organização, configure `repository` como `organizacao/repositorio` em `instalador/api/catalog-source.json`. Em sistemas já instalados, o administrador pode editar `/usr/local/share/saci-installer/catalog-source.json` e clicar em **Atualizar catálogo**. A loja lê esse arquivo a cada atualização.
