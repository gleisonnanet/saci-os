"""Create offline high-contrast boot selector states from the replaceable background."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

FONTS = Path('/usr/share/fonts/truetype/dejavu')
def font(size, bold=False):
    return ImageFont.truetype(str(FONTS / ('DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf')),size)

LOCALES={
 'pt-BR':{
  'heading':'Escolha como iniciar','sub':'Selecione uma opção para continuar.',
  'installer':('Instalar Tribo OS','Abre o assistente de instalação.'),
  'boot':('Iniciar Tribo OS','Inicia o ambiente instalado.'),
  'diag':('Diagnóstico','Mostra as mensagens detalhadas do carregamento.'),
  'advanced':('Opções avançadas','Ambiente de recuperação e opções do FreeBSD.'),
  'console':('Console','Abre o console do carregador.'),
  'off':'Desativado','on':'Ativado','keys':'↑ ↓  Selecionar    Enter  Confirmar    F1  Diagnóstico    Esc  Console',
  'footer':'INICIALIZAÇÃO AUTOMÁTICA • pressione uma tecla para interromper'},
 'en-US':{
  'heading':'Choose how to start','sub':'Select an option to continue.',
  'installer':('Install Tribo OS','Open the installation assistant.'),
  'boot':('Start Tribo OS','Start your installed environment.'),
  'diag':('Diagnostics','Show detailed boot messages.'),
  'advanced':('Advanced options','Recovery environment and FreeBSD options.'),
  'console':('Console','Open the native loader console.'),
  'off':'Off','on':'On','keys':'↑ ↓  Navigate    Enter  Select    F1  Diagnostics    Esc  Console',
  'footer':'AUTOMATIC START • press any key to pause'},
 'es-ES':{
  'heading':'Elige cómo iniciar','sub':'Selecciona una opción para continuar.',
  'installer':('Instalar Tribo OS','Abre el asistente de instalación.'),
  'boot':('Iniciar Tribo OS','Inicia el entorno instalado.'),
  'diag':('Diagnóstico','Muestra los mensajes detallados de arranque.'),
  'advanced':('Opciones avanzadas','Recuperación y opciones de FreeBSD.'),
  'console':('Consola','Abre la consola del cargador.'),
  'off':'Desactivado','on':'Activado','keys':'↑ ↓  Navegar    Enter  Seleccionar    F1  Diagnóstico    Esc  Consola',
  'footer':'INICIO AUTOMÁTICO • pulsa una tecla para pausar'},
}
def prepare(source:Path,out:Path):
    out.mkdir(parents=True,exist_ok=True)
    bg=Image.open(source).convert('RGBA').resize((1280,720),Image.Resampling.LANCZOS)
    for lang,m in LOCALES.items():
      for kind in ('boot','installer'):
       for selected in range(1,5):
        for diagnostic in (False,True):
          image=bg.copy();d=ImageDraw.Draw(image)
          d.text((96,53),'TRIBO',font=font(29,True),fill='#edf2ed')
          d.text((210,61),'OS',font=font(17),fill='#90aac6')
          d.rounded_rectangle((1103,50,1185,85),radius=17,fill='#122034',outline='#2b4560')
          d.text((1144,67),'UEFI',font=font(15,True),fill='#b2d4f1',anchor='mm')
          d.text((96,129),m['heading'],font=font(40,True),fill='#f4f6f3')
          d.text((98,184),m['sub'],font=font(20),fill='#a8b8ca')
          choices=[m[kind],m['diag'],m['advanced'],m['console']]
          for n,(name,desc) in enumerate(choices,1):
            y=242+(n-1)*88;active=selected==n
            d.rounded_rectangle((94,y,1186,y+75),radius=13,
              fill='#142b40' if active else '#111a26',outline='#68a8e1' if active else '#283b50',width=2 if active else 1)
            d.rounded_rectangle((112,y+17,152,y+57),radius=10,fill='#76b8ee' if active else '#203044')
            d.text((132,y+37),str(n),font=font(17,True),fill='#102235' if active else '#a6c1db',anchor='mm')
            d.text((175,y+13),name,font=font(22,True),fill='#f4f6f3')
            d.text((175,y+42),desc,font=font(15),fill='#b0c4d8')
            if n==2:
              status=m['on'] if diagnostic else m['off']
              d.text((1157,y+38),status,font=font(16,True),fill='#87cbff' if diagnostic else '#92a8c0',anchor='rm')
            elif active:d.text((1157,y+38),'›',font=font(32),fill='#d1ebff',anchor='rm')
          d.text((96,620),m['footer'],font=font(13,True),fill='#8297ae')
          d.text((96,661),m['keys'],font=font(16),fill='#bdcfe3')
          image.save(out/f'{kind}-{lang}-{selected}-{int(diagnostic)}.png')
if __name__=='__main__':
    prepare(Path(sys.argv[1]),Path(sys.argv[2]))
