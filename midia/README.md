# Mídia do Saci OS

## Como a ISO é gerada hoje

O `builder/` monta a ISO do Saci a partir de uma **ISO de quiosque de base**. Essa base é a `bootonly` oficial do FreeBSD 15.2-RC1 já acrescida de Xorg, Firefox e Python (veja `pacotes.txt`). Sobre ela, o builder grava os arquivos **deste repositório**:

| Origem no repositório | Destino na mídia |
| --- | --- |
| `instalador/api/main.py`, `paje_screen.py` | `/usr/local/share/saci-installer/` |
| `instalador/sistema/saci-xsession.sh` | `/usr/local/share/saci-installer/` |
| `web/` | `/usr/local/share/saci-installer/ui/` |
| `instalador/sistema/saci-boot-kiosk.sh` | `/usr/local/sbin/saci-boot-kiosk.sh` |
| `instalador/sistema/saci-install-lab.sh` | `/usr/local/sbin/saci-install-lab` |
| `instalador/sistema/saci_kiosk` | `/etc/rc.d/saci_kiosk` |
| `instalador/sistema/70-paje-qemu.conf` | `/usr/local/etc/X11/xorg.conf.d/` |

O builder também remove da mídia qualquer `developer.pub` e o `__pycache__` herdados da base. `rc.conf.midia` e `loader.conf.midia` registram a configuração presente na base validada.

## Limite conhecido

A ISO de base ainda não é gerada por um script deste repositório. Ela foi produzida no laboratório do livro (Cap. 7) e tem cerca de 5,3 GB, acima do limite de 2 GiB por arquivo dos Releases do GitHub. **O próximo passo do projeto** é o script `gerar-base.sh`: partir da `bootonly` oficial, instalar os pacotes de `pacotes.txt` com `pkg` em uma árvore de staging e remontar a imagem com `release/amd64/mkisoimages.sh`. Até lá, quem não tem a ISO de base pode estudar e testar os apps com `laboratorio/ver-apps-no-navegador.sh`.
