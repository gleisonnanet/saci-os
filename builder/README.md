# Oficina de mídia do Pajé

Execute `./iniciar.sh` no host e abra http://127.0.0.1:18408. O assistente usa os pacotes locais Python 3.11+, FastAPI, Uvicorn, curl, xorriso, OpenSSH e QEMU com GTK. A primeira edição atende FreeBSD 15.2-RC1 amd64 em QEMU BIOS.

| Pasta | Conteúdo |
| --- | --- |
| cache/15.2-RC1 | Mídia e distribuições verificadas. O assistente reutiliza os materiais do laboratório ou baixa da origem oficial. |
| desenvolvimento/apps | Área para trabalhar antes de escolher o que publicar. |
| edicoes/demonstracao | Perfil da edição, arquivos de configuração e apps selecionados. |
| execucoes | Log e resultado de cada build, sem cópia do disco de teste. A VM de preparo tem seu próprio disco persistente. |
| saidas | Uma ISO por perfil (`saci.iso` ou `freebsd.iso`) e sua soma SHA-256. A publicação substitui a mídia anterior após a verificação. |

**Mídia de referência FreeBSD.** Escolha o perfil FreeBSD para reconstruir a bootonly com os conjuntos locais e o manifesto.

**Demonstração Saci.** O perfil Saci usa a ISO de quiosque validada como insumo versionado. Confere a soma da ISO, inclui a pasta da edição em /paje e recria o catálogo de boot BIOS. A saída só é publicada após reler e conferir os conjuntos. O hash da saída identifica aquela execução. A validação de BIOS por CD-ROM cobre o alvo inicial do laboratório. UEFI e boot por pendrive precisam de validações próprias.

**Preparação a partir de uma instalação limpa.** Na etapa 2, abra a ISO oficial, instale no disco dedicado, habilite o serviço SSH e desligue a VM. Abra pelo disco, autorize a chave no terminal do host e verifique a conexão. O botão de envio cria uma pasta privada com a edição na home do usuário da VM. Esta primeira implementação entrega os arquivos. A conversão completa desse convidado limpo em uma edição equivalente ao quiosque, e o registro dos apps no desktop, são etapas posteriores. A geração disponível hoje usa as duas mídias de referência descritas acima.

O QEMU de teste usa um disco próprio e rede desativada. A VM de preparo tem rede e uma porta SSH vinculada ao loopback do host. O disco instalado usado nas demonstrações anteriores fica separado.

Os testes reutilizam `saci-teste.qcow2` ao lado da pasta do laboratório. Gerar uma ISO não recria o disco.
