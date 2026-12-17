# Tribo Boot

Camada de apresentação do carregador nativo FreeBSD. O código do kernel, os
drivers, o sistema de arquivos, os scripts rc originais e o binário loader
não são substituídos.

## Imagens substituíveis

| Arquivo em `images/` | Uso |
|---|---|
| logo.png | Emblema opcional; não é apresentado isoladamente no seletor |
| menu.png | Fundo abstrato, utilizado para compor o seletor UEFI |
| installer.png | Splash da mídia de instalação |
| boot.png | Splash do sistema instalado |
| shutdown.png | Imagem de desligamento (se suportada pelo kernel) |
| boot-loop.mp4 | Vídeo de inicialização, em loop, com fallback para PNG |

Use PNG RGBA, sem entrelaçamento (splash e menu: 1280×720; logo: 400×400). O builder gera variantes nativas menores e os estados do seletor nos três idiomas.
Substitua mantendo os nomes; a ISO copia esses arquivos para
`/boot/images/tribo/`. Não inclua indicadores de progresso desenhados na imagem.

Menu: Enter inicia, F1/D alterna o diagnóstico quando a sequência
de tecla é reconhecida pelo firmware (D sempre disponível), Esc abre o
console nativo e as opções de recuperação permanecem disponíveis.
Digite `menu` no prompt para retornar ao menu. O indicador do loader
acompanha eventos reais de carregamento do kernel e dos módulos.
O splash nativo é estático; depois que o Xorg está disponível, o vídeo H.264 em loop mantém a imagem enquanto dez segmentos animam a atividade. A reprodução é redimensionada à saída real e a imagem estática continua disponível como fallback. O indicador de atividade
vai e volta, e os marcos reais são: interface gráfica, API respondendo,
navegador iniciado e primeiro quadro do desktop/instalador. F1 ou Esc
alternam os logs na animação. Sem resposta do navegador por 60 segundos,
a apresentação sai para revelar a falha em vez de bloquear a sessão.

Fontes: https://man.freebsd.org/cgi/man.cgi?query=loader.conf&sektion=5
e https://man.freebsd.org/cgi/man.cgi?query=splash&sektion=4 .

## Identidade visual

O primeiro anel, produzido no ComfyUI local, permanece em
`conceitos/conceito-01.png` como referência histórica. O boot atual utiliza a
animação cinematográfica aprovada da singularidade e seu primeiro quadro. A arte ativa fica
exclusivamente em `images/` e pode ser substituída independentemente, sem
modificar o Lua. Os arquivos de autoria do vídeo ficam em `conceitos/`.

O carregador BIOS distribuído com FreeBSD 15 não inclui modo gráfico por
padrão. Nesse modo permanece o menu textual com recuperação e diagnóstico;
o modo gráfico completo exige o carregador nativo UEFI (GOP) ou uma compilação
especial do loader BIOS. Não substituímos o binário oficial.

## Firmware e testes

A ISO tem duas entradas El Torito, BIOS e UEFI, com o payload EFI extraído
da mídia oficial verificada. Para novas instalações completas o instalador
cria uma ESP separada (p4); mantém p1 BIOS, p2 UFS e p3 dados ZFS.
Uma VM BIOS existente não é reparticionada pela atualização de apresentação.
O driver SCFB utiliza o framebuffer do firmware UEFI sem forçar modos VESA.
Os logs originais permanecem acessíveis. Trocas de vídeo do firmware/kernel/Xorg
podem produzir intervalos pretos dependentes do hardware: não se promete
uma duração zero sem medi-la em cada máquina.

## Vídeo e seletor

`images/boot-loop.mp4` é um vídeo H.264 nativo de 3840×2160, 24 fps,
10 segundos, selecionado pelo usuário em `conceitos/singularidade-cinematica-4k.mp4`.
A arte cinematográfica foi animada em GLSL e renderizada na GPU por
EGL/OpenGL, com codificação FFmpeg/NVENC. O vídeo escolhido é copiado sem
alterações para o arquivo mestre do boot; não depende do ComfyUI. O primeiro quadro alimenta o splash estático nativo.
O builder gera versões 720p/1080p para evitar decodificação 4K desnecessária
em telas menores. A versão integral permanece disponível para 4K.
É possível substituir o vídeo pelo mesmo nome. Um `installer-loop.mp4`
opcional prevalece no instalador.

A apresentação UEFI separa o fundo dos controles e mantém o menu nativo
como alternativa de recuperação. O layout é gerado em pt-BR, en-US e es-ES
e usa as teclas ↑/↓, números, Enter, F1 e Esc. Em BIOS o seletor permanece
textual e nenhuma miniatura é desenhada.

### Inicialização silenciosa

A configuração padrão da VM usa firmware UEFI; a opção BIOS de compatibilidade
continua disponível por `TRIBO_FIRMWARE=BIOS`. No boot automático silencioso,
o arquivo de configuração de rc captura a saída dos serviços em
`/tmp/tribo-rc.log`. O menu de diagnóstico desativa esse comportamento, e o
splash X11 disponibiliza o log com F1. Se o armazenamento temporário não
estiver acessível, a saída continua no console. O loader e o kernel nativos
continuam intactos. A identidade do instalador utiliza `web/tribo-mark.svg`, que
pode ser substituída independentemente dos ícones dos aplicativos.
