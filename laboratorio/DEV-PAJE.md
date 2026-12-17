# Desenvolvimento do Pajé em QEMU

Execute `/storage/fast/Linux/start-vm.sh`. Esse é o fluxo padrão de desenvolvimento: o próprio start publica alterações dos fontes do terminal, desktop e tokens na pasta compartilhada 9p e mantém a sincronização enquanto a VM estiver ligada.

Edite os arquivos originais em `saci-os/instalador/grafico/terminal`, `saci-os/web/app/paje` ou `saci-os/web/paje-ui/css`. A revisão da interface muda automaticamente. O frontend acompanha as revisões e recarrega; o tmux conserva as sessões. O compartilhamento é montado somente para leitura. Em hardware físico ou quando o compartilhamento não estiver disponível, o sistema usa os arquivos instalados.

O fluxo de hot reload cobre HTML, CSS, JavaScript e ativos estáticos. Alterações no backend requerem recarga do serviço correspondente.
