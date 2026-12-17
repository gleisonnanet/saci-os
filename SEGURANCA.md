# Segurança da edição de demonstração

## Padrões deste repositório

- Na mídia, o assistente usa a porta 8000 local. A opção de instalação remota habilita HTTPS temporário na porta 8443. Confira a impressão digital do certificado na tela local.
- No sistema instalado, a porta 8000 redireciona a navegação externa para HTTPS na porta 8445. A porta 8443 fornece diagnóstico. A API compartilha um processo e mantém sessões distintas para o quiosque e para o navegador remoto. A instalação de pacotes exige confirmação por senha. Use uma rede confiável.
- **Nenhuma chave SSH no repositório.** A conta de desenvolvimento `sacidev`, com SSH por chave, só é criada se quem gera a mídia copiar a **própria** chave pública para `/usr/local/share/saci-installer/developer.pub`. O builder remove qualquer `developer.pub` herdado da ISO de base.
- A senha direta de root fica bloqueada. A conta inicial pertence ao grupo wheel e pode executar `doas -s` com sua própria senha. Conceder wheel a outra conta dá a ela esse mesmo poder.
- Confira o disco de destino e faça backup antes de confirmar a instalação, inclusive em hardware físico.

## Limites conhecidos

- O sistema instalado recebe uma cópia de `/usr/local` da mídia, inclusive a API do instalador. O gravador verifica o marcador do desktop instalado e recusa a execução nesse sistema.
- Se a mídia tiver o arquivo de token, ele também é copiado para o sistema instalado. Use tokens só em mídias de teste.
- A mídia inicia o Firefox como `kiosk`. No disco instalado, ele usa a conta escolhida. Contas bloqueadas ou com shell `nologin` usam uma conta gráfica separada para manter o bloqueio.

Para relatar um problema de segurança, abra uma issue sem detalhes de exploração e peça um contato privado.
