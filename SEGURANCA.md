# Segurança da edição de demonstração

## Padrões deste repositório

- **API do instalador só no convidado.** `saci-boot-kiosk.sh` inicia o Uvicorn em `127.0.0.1:8000`. Para acompanhar pelo host durante testes, defina `saci_kiosk_api_host="0.0.0.0"` no `rc.conf` da mídia e encaminhe a porta **somente para o loopback do host** (`hostfwd=tcp:127.0.0.1:PORTA-:8000`).
- **Instalação remota desligada.** O navegador do quiosque instala sem token. Por outra origem, `/api/setup/install` só aceita `Authorization: Bearer <token>` se a mídia tiver o arquivo `/usr/local/etc/saci-install-token`. O repositório não traz esse arquivo. Para testes automatizados, gere um token aleatório por mídia (`python3 -c "import secrets;print(secrets.token_urlsafe(32))"`).
- **Nenhuma chave SSH no repositório.** A conta de desenvolvimento `sacidev`, com SSH por chave, só é criada se quem gera a mídia copiar a **própria** chave pública para `/usr/local/share/saci-installer/developer.pub`. O builder remove qualquer `developer.pub` herdado da ISO de base.
- **Login de root desativado** no sistema instalado (`pw usermod root -w no`). O `base.txz` traz o root sem senha, e o instalador ainda não pede uma. O modo single-user continua disponível no console.
- **Proteção do disco.** `saci-install-lab.sh` só grava em VM QEMU, em disco com o serial `SACI-LAB-EMPTY`, sem partições, e depois de conferir o SHA-256 de `base.txz` e `kernel.txz` contra o MANIFEST.

## Limites conhecidos

- O sistema instalado recebe uma cópia de `/usr/local` da mídia, inclusive a API do instalador. A rota de instalação continua lá, mas recusa o disco já particionado.
- Se a mídia tiver o arquivo de token, ele também é copiado para o sistema instalado. Use tokens só em mídias de teste.
- A sessão do quiosque roda o Firefox com a conta sem privilégios `kiosk`.

Para relatar um problema de segurança, abra uma issue sem detalhes de exploração e peça um contato privado.
