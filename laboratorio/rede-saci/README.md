# Laboratório de armazenamento Saci

Compartilhamentos sintéticos, isolados na pasta `storage` deste diretório.
Os serviços escutam apenas em 127.0.0.1 no host; na VM QEMU com NAT,
utilize 10.0.2.2. Não exponha essas credenciais ou serviços na rede.

| Protocolo | Endereço na VM | Estado |
|---|---|---|
| SFTP | 10.0.2.2:22222 | CRUD validado no backend; conexão e leitura na VM |
| WebDAV | https://10.0.2.2:18443 | CRUD validado no backend; cópia real na VM |
| SMB | 10.0.2.2:14445, TRIBO | CRUD validado no backend; conexão real no QEMU |
| FTPS explícito | 10.0.2.2:21210 | CRUD validado no backend |
| S3 | https://10.0.2.2:19000, documents | CRUD no backend; backup concluído na VM |

O formulário Saci inclui o botão **Preencher conexão de teste (VM)** quando
o compartilhamento dev está presente. As credenciais são exclusivamente
de teste; a CA e a chave pública SSH são usadas para verificar os servidores.
O script `testar.py` valida operações em arquivos sintéticos, sem alterar
arquivos pessoais. Os backups do teste são mantidos em `storage/documents`.

## Backup
No Saci: Discos remotos → Backup S3. Conecte um bucket com escrita habilitada,
escolha as bibliotecas, configure o prefixo e execute após confirmar.
Cada operação cria um novo prefixo; não apaga versões anteriores.
O backup real de Documentos e Modelos 3D foi confirmado no servidor.
Não inclui Desktop, Downloads ou Projects. A VM atual está em UFS;
a política de compressão LZ4 só é aplicável a datasets ZFS configurados.
Agendamento por intervalo e restauração assistida foram adicionados e testados.
O manifesto de conclusão é gravado depois da cópia; a restauração cria uma
pasta separada, sem sobrescrever arquivos originais. É possível guardar, com
consentimento explícito, a credencial S3 em arquivo local modo 0600 para
agendamento depois de reiniciar. Não há sincronização bidirecional.
O teste SMB usa `compat-smb.py` para corrigir duas respostas incompatíveis
do servidor Impacket de laboratório; não altera o cliente rclone do Tribo.

## ZFS na instalação
A ISO nova usa UFS no sistema e um pool ZFS tribohome na partição separada
/home. Apenas as seis bibliotecas S3 recebem datasets com compression=lz4.
Desktop, Downloads e Projects herdam compression=off. A preservação de /home
UFS antiga conserva o formato sem migração automática. A instalação ZFS
ainda precisa de teste de primeira inicialização em disco vazio.

## MTP
O Samsung conectado ao host foi encaminhado à VM por USB, sem reiniciar.
O usuário da VM atual não tem acesso direto aos dispositivos USB. A
próxima instalação inclui libmtp, simple-mtpfs e a integração de volumes
MTP, com montagem inicial somente leitura e cópia para o Workspace.
Não foi efetuada qualquer leitura de arquivos pessoais nem escrita no telefone.

Para parar os serviços de teste:
```sh
systemctl --user stop tribo-lab-sftp tribo-lab-webdav tribo-lab-smb tribo-lab-ftps tribo-lab-s3
```
