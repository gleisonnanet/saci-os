"""Install Tribo Xcursor resources as the session owner, with no desktop daemon."""
import base64
import gzip
import re
import json
from pathlib import Path
import sys
import tempfile
import os


def write(path, data):
    path.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        f.write(data)
    os.replace(f.name,path)


def recolor(masks, kind, color):
    """Only tint the premultiplied foreground and edge, preserving badges and Xcursor headers."""
    rgb=bytes.fromhex(color[1:])
    def linear(c):
        value=c/255
        return value/12.92 if value<=.04045 else ((value+.055)/1.055)**2.4
    r,g,b=map(linear,rgb)
    light=.2126*r+.7152*g+.0722*b<=.179
    base,ink,edge=(base64.b64decode(masks[k][kind],validate=True) for k in ('base','ink','edge'))
    result=bytearray(base)
    for channel,tint in enumerate(reversed(rgb)):
        for idx in range(channel,len(base),4):
            if base[idx]==ink[idx]==edge[idx]:
                continue
            alpha=base[idx-channel+3]
            fill=(ink[idx]-base[idx])*tint
            result[idx]=min(alpha,max(0,(edge[idx] if light else base[idx])+(fill+127)//255))
    return bytes(result)


def install(home, style, size, resources, color=None):
    if style not in ('system','graphite','snow','lagoon','amber','custom') or size not in (24,32,40,48):
        raise ValueError('cursor')
    if style=='custom' and not re.fullmatch('#[0-9a-fA-F]{6}',color or ''):
        raise ValueError('cursor color')
    config=home/'.config/gtk-3.0/settings.ini'
    if not config.exists():
        write(config, b'[Settings]\n')
    text=config.read_text()
    if '[Settings]' not in text:
        text = '[Settings]\n' + text
    theme='Tribo-'+style
    settings=''
    if style!='system':
        folder=home/'.icons'/theme
        catalog=json.loads(gzip.decompress(resources.read_bytes()))
        for kind,encoded in (catalog['masks']['base'] if style=='custom' else catalog['themes'][style]).items():
            group=[kind,*catalog['aliases'][kind].split()]
            if any(not re.fullmatch('[a-z0-9_-]+',key) for key in group):
                raise ValueError('cursor name')
            data=recolor(catalog['masks'],kind,color) if style=='custom' else base64.b64decode(encoded,validate=True)
            if not data.startswith(b'Xcur'):
                raise ValueError('cursor file')
            for name in group:
                write(folder/'cursors'/name,data)
        write(folder/'index.theme',f'[Icon Theme]\nName={theme}\nInherits=Adwaita\n'.encode())
        # Propaga o tema para TODO o X11 (apps nativos, Qt, Electron, terminal e janela raiz)
        write(home/'.icons/default/index.theme',f'[Icon Theme]\nInherits={theme}\n'.encode())
        xres = home/'.Xresources'
        old_xres = xres.read_text() if xres.is_file() else ''
        kept = [ln for ln in old_xres.splitlines() if not ln.strip().startswith(('Xcursor.theme:', 'Xcursor.size:'))]
        kept.extend([f'Xcursor.theme: {theme}', f'Xcursor.size: {size}'])
        write(xres, ('\n'.join(kept).strip() + '\n').encode())
        settings=f'gtk-cursor-theme-name={theme}\ngtk-cursor-theme-size={size}\n'
    backup=home/'.config/tribo/previous-cursor'
    lines=text.splitlines(keepends=True)
    previous=''.join(line for line in lines if line.partition('=')[0].strip() in ('gtk-cursor-theme-name','gtk-cursor-theme-size'))
    if style!='system' and not backup.exists():
        write(backup,previous.encode())
    if style=='system':
        if not backup.exists():
            return
        settings=backup.read_text()
    clean=''.join(line for line in lines if line.partition('=')[0].strip() not in ('gtk-cursor-theme-name','gtk-cursor-theme-size'))
    write(config,clean.replace('[Settings]\n','[Settings]\n'+settings,1).encode())
    if style=='system':
        backup.unlink(missing_ok=True)


if __name__=='__main__':
    if os.geteuid()==0:
        sys.exit(1)
    install(Path.home(),sys.argv[1],int(sys.argv[2]),Path(__file__).parent/'ui/paje-ui/cursors.json.gz',sys.argv[3] if len(sys.argv)>3 else None)
