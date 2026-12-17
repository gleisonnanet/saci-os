# Módulo de aplicativo do Pajé

Copie esta pasta para `freebsd-minimal/apps/app/meu-app`. O nome do diretório é o identificador do domínio. Selecione **Vincular pasta** na loja para desenvolver ou **Instalar** para registrar uma cópia. O registro sobrevive ao reinício. A remoção pela loja desativa o domínio.

O frontend fica em `frontend/` e usa os tokens do Pajé. A primeira chamada a `/api/apps/meu-app/api/exemplo` na API principal carrega a entrada declarada em `paje.json`. Para acrescentar endpoints, crie um arquivo em `servidor/modulos/` com um APIRouter chamado `router`. Imports relativos entre módulos do domínio são aceitos. Apps antigos sem manifesto continuam registrados como interfaces web.

Declare as dependências Python da edição em `requirements.txt`, uma por linha. Elas são verificadas na primeira chamada. Prepare essas dependências no ambiente Python do sistema antes de distribuir o módulo. Falta de biblioteca, versão incompatível e erro de importação aparecem na ficha da loja. A API conserva o erro até a revisão dos arquivos mudar ou até o aplicativo ser registrado novamente.

A API executa cada domínio em um processo privado sob demanda e troca mensagens por um socket interno. Há um endereço HTTP público para todos os módulos e nenhuma porta HTTP individual. O adaptador atende requisições e respostas HTTP de até 8 MiB e aplica um limite de 15 segundos para iniciar e atender a chamada. WebSockets e streaming contínuo exigem outro adaptador.
