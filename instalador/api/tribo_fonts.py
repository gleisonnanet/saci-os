"""Fontconfig and Firefox preferences. Run as the active user, never as root."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = (HERE/'ui' if (HERE/'ui').is_dir() else HERE.parent.parent/'web')/'paje-ui/fonts'
CONFIG = Path.home()/'.config'
PROFILE = CONFIG/'tribo/fonts.json'
CONF = CONFIG/'fontconfig/conf.d/99-tribo.conf'
DEFAULTS = dict(sans='inter',mono='jetbrainsmono',scale=100,antialias=True,hint='slight',rgba='rgb',
                lcdfilter='lcddefault',dpi=96,webrender=True,
                installed=['inter','jetbrainsmono'])
CATALOG = json.loads((ROOT/'catalog.json').read_text())
for metadata in ROOT.glob("gf-*/family.json"):
    CATALOG[metadata.parent.name] = json.loads(metadata.read_text())


def check(state):
    if not isinstance(state,dict):
        raise ValueError('profile')
    # Backwards compatibility with older fonts.json missing lcdfilter/dpi/webrender
    merged = {**DEFAULTS, **state}
    if merged.keys()!=DEFAULTS.keys():
        raise ValueError('profile')
    state = merged
    installed=state['installed']
    if not isinstance(installed,list) or len(installed)>len(CATALOG) or not all(isinstance(i,str) and i in CATALOG for i in installed):
        raise ValueError('installed')
    if not set(DEFAULTS['installed']).issubset(installed):
        raise ValueError('required')
    for role in ('mono','sans'):
        if state[role] not in installed or CATALOG[state[role]]['role']!=role:
            raise ValueError(role)
    if type(state['scale']) is not int or not 85<=state['scale']<=130 or type(state['antialias']) is not bool:
        raise ValueError('scale')
    if state['hint'] not in ('none','slight','medium','full') or state['rgba'] not in ('none','rgb','bgr','vrgb','vbgr'):
        raise ValueError('render')
    if state['lcdfilter'] not in ('lcdnone','lcddefault','lcdlight','lcdlegacy'):
        raise ValueError('lcdfilter')
    if type(state['dpi']) is not int or not 72<=state['dpi']<=240:
        raise ValueError('dpi')
    if type(state['webrender']) is not bool:
        raise ValueError('webrender')
    return state


def load():
    try:
        return check(json.loads(PROFILE.read_text()))
    except (ValueError,TypeError,OSError):
        return dict(DEFAULTS)


def xml(state):
    from xml.etree.ElementTree import Element, SubElement, tostring
    doc=Element('fontconfig')
    for slug in state['installed']:
        SubElement(doc,'dir').text=str(ROOT/slug)
    for generic,role in [('sans-serif','sans'),('system-ui','sans'),('monospace','mono')]:
        match=SubElement(doc,'match',target='pattern')
        test=SubElement(match,'test',name='family',qual='first')
        SubElement(test,'string').text=generic
        edit=SubElement(match,'edit',name='family',mode='prepend',binding='strong')
        SubElement(edit,'string').text=CATALOG[state[role]]['name']
    match=SubElement(doc,'match',target='font')
    def assign(name,kind,value):
        edit=SubElement(match,'edit',name=name,mode='assign')
        SubElement(edit,kind).text=str(value).lower()
    assign('antialias','bool',state['antialias'])
    assign('hinting','bool',state['hint']!='none')
    assign('hintstyle','const','hint'+state['hint'])
    assign('rgba','const',state['rgba'] if state['antialias'] else 'none')
    assign('lcdfilter','const',state['lcdfilter'] if state['antialias'] else 'lcdnone')
    return tostring(doc,encoding='unicode')


def prefs(state):
    values={'font.default.x-western':'sans-serif',
            'font.name.sans-serif.x-western':CATALOG[state['sans']]['name'],
            'font.name.monospace.x-western':CATALOG[state['mono']]['name'],
            'font.size.variable.x-western':round(16*state['scale']/100),
            'font.size.fixed.x-western':round(14*state['scale']/100)}
    if state.get('webrender', True):
        values.update({
            'gfx.webrender.all': True,
            'layers.acceleration.force-enabled': True,
            'gfx.font_rendering.cleartype_params.rendering_mode': 5,
            'gfx.font_rendering.cleartype_params.cleartype_level': 100,
        })
    else:
        values.update({
            'gfx.webrender.all': False,
            'layers.acceleration.force-enabled': False,
        })
    return ''.join(f'user_pref("{key}", {json.dumps(value)});\n' for key,value in values.items())


def write(path,text):
    path.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(mode='w',dir=path.parent,delete=False) as out:
        out.write(text)
    os.replace(out.name,path)


def gtk_files(state):
    """Keep native GTK3 controls consistent with this user's typography."""
    import re
    directory = CONFIG / 'gtk-3.0'
    ini = directory / 'settings.ini'
    css = directory / 'gtk.css'
    family = CATALOG[state['sans']]['name']
    if any(char in family for char in '\r\n'):
        raise ValueError('family')
    values = {
        'gtk-font-name': f"{family} {round(10 * state['scale'] / 100, 2):g}",
        'gtk-xft-antialias': str(int(state['antialias'])),
        'gtk-xft-hinting': str(int(state['hint'] != 'none')),
        'gtk-xft-hintstyle': 'hint' + state['hint'],
        'gtk-xft-rgba': state['rgba'] if state['antialias'] else 'none',
        'gtk-xft-dpi': str(int(state.get('dpi', 96)) * 1024),
    }
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    from tribo_gtk import files
    enabled = not (CONFIG / 'tribo/disable-gtk').exists()
    themes = files(CONFIG, ROOT.parent / 'css/tokens.css') if enabled else {}
    text = ini.read_text() if ini.exists() else ''
    theme = re.search(r'(?m)^gtk-theme-name\s*=\s*(.+)$', text)
    if not theme or theme[1].strip() in ('Tribo', 'Adwaita'):
        values['gtk-theme-name'] = 'Tribo' if enabled else 'Adwaita'
        if enabled:
            values['gtk-application-prefer-dark-theme'] = 'true'
        elif theme and theme[1].strip() == 'Tribo':
            text = text.replace('gtk-application-prefer-dark-theme=true\n','')
    section = re.search(r'(?m)^\[Settings\][ \t]*$', text)
    if not section:
        text = text.rstrip() + '\n[Settings]\n'
        section = re.search(r'(?m)^\[Settings\]$', text)
    start = section.end()
    following = re.search(r'(?m)^\[', text[start:])
    end = start + following.start() if following else len(text)
    lines = [line for line in text[start:end].splitlines()
             if line.partition('=')[0].strip() not in values]
    lines.extend(f'{key}={value}' for key, value in values.items())
    result = text[:start] + '\n' + '\n'.join(lines).strip('\n') + '\n' + text[end:]
    styles = css.read_text() if css.exists() else ''
    include = '@import url("tribo-controls.css");'
    if enabled:
        styles = styles.replace(include + '\n','')
    elif include not in styles:
        styles = include + '\n' + styles
    # Preserve native widget colors, focus indicators and high contrast.
    controls = """button, entry, combobox button, spinbutton { border-radius: 8px; }
menu, popover, tooltip { border-radius: 10px; }
menuitem { border-radius: 4px; padding: 5px 9px; }
scale trough, scale highlight { border-radius: 4px; }
"""
    return {**themes, ini: result, directory / 'tribo-controls.css': controls, css: styles}


def xft_resources(state, original):
    options = {
        'Xft.dpi': int(state.get('dpi', 96)),
        'Xft.hintstyle': 'hint' + state['hint'],
        'Xft.hinting': int(state['hint'] != 'none'),
        'Xft.antialias': int(state['antialias']),
        'Xft.rgba': state['rgba'] if state['antialias'] else 'none',
        'Xft.lcdfilter': state.get('lcdfilter', 'lcddefault') if state['antialias'] else 'lcdnone',
    }
    lines = [line for line in original.splitlines() if line.partition(':')[0].strip() not in options]
    lines.extend(f'{key}: {value}' for key, value in options.items())
    return '\n'.join(lines) + '\n'


def session_xft(state):
    """GTK on X11 consults the display's Xft resources before settings.ini."""
    if not os.getenv('DISPLAY'):
        return
    from ctypes import CDLL, c_char_p, c_void_p, c_ulong
    x = CDLL('/usr/local/lib/libX11.so')
    x.XOpenDisplay.restype = c_void_p
    display = c_void_p(x.XOpenDisplay(None))
    if not display:
        return
    try:
        x.XDefaultRootWindow.restype = c_ulong
        root = c_ulong(x.XDefaultRootWindow(display))
        x.XResourceManagerString.restype = c_char_p
        old = x.XResourceManagerString(display) or b''
        data = xft_resources(state, old.decode('latin1')).encode('latin1')
        if old != data:
            # XA_RESOURCE_MANAGER, XA_STRING, format 8, PropModeReplace.
            x.XChangeProperty(display, root, 23, 31, 8, 0, data, len(data))
    finally:
        x.XCloseDisplay(display)


def apply(state):
    check(state)
    for slug in state['installed']:
        data=(ROOT/slug/'regular.ttf').read_bytes()
        if hashlib.sha256(data).hexdigest()!=CATALOG[slug]['sha256']:
            raise ValueError('integrity')
    updates=gtk_files(state)
    backups={p:p.read_text() if p.exists() else None for p in updates}
    previous=load()
    write(CONF,xml(state))
    try:
        for generic,role in [('sans-serif','sans'),('monospace','mono')]:
            family=subprocess.check_output(['/usr/local/bin/fc-match','-f','%{family[0]}',generic],timeout=6,text=True)
            if family!=CATALOG[state[role]]['name']:
                raise RuntimeError('Fontconfig: '+family)
        for path,content in updates.items():
            if backups[path]!=content:
                write(path,content)
        write(PROFILE,json.dumps(state))
    except Exception:
        write(CONF,xml(previous))
        for path,content in backups.items():
            if content is None:
                path.unlink(missing_ok=True)
            elif not path.exists() or path.read_text()!=content:
                write(path,content)
        raise


if __name__=='__main__':
    if os.geteuid()==0:
        sys.exit('Requires a user session')
    state=load()
    action=sys.argv[1]
    if action=='init':
        apply(state)
        try:
            session_xft(state)
        except OSError as error:
            print(error,file=sys.stderr)
    elif action=='save':
        state=check(json.load(sys.stdin))
        apply(state)
        try:
            session_xft(state)
        except OSError as error:
            print(error,file=sys.stderr)
        try:
            subprocess.run(['/usr/local/bin/fc-cache', '-f'], timeout=12, check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except OSError:
            pass
    if action in ('prefs','init'):
        print(prefs(dict(state, scale=100) if action=='init' else state),end='')
    else:
        print(json.dumps(state))
