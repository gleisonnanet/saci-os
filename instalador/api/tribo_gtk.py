"""Generate the two GTK 3 variants from the installed Tribo design tokens."""
import re

RULES = """
@define-color theme_selected_bg_color $color-primary;
@define-color theme_selected_fg_color #121212;
@define-color theme_bg_color $color-surface;
@define-color theme_fg_color $color-text;
@define-color theme_base_color $color-bg;
@define-color theme_text_color $color-text;
window.background, dialog.background { background-color: $color-bg; color: $color-text; }
headerbar, toolbar, .titlebar {
  background-image: none;
  background-color: $color-surface;
  color: $color-text;
  border-color: $color-border;
  box-shadow: none;
}
button, entry, spinbutton {
  border-radius: $radius-md;
  border-color: $color-border;
  background-image: none;
  background-color: $color-surface-elevated;
  color: $color-text;
  text-shadow: none;
  box-shadow: none;
}
button:hover, menuitem:hover, modelbutton:hover {
  background-color: $color-surface-hover;
  color: $color-text;
}
entry:focus, button:focus, spinbutton:focus { border-color: $color-primary; }
button:disabled, entry:disabled, menuitem:disabled { color: alpha($color-text,0.5); }
button.suggested-action, switch:checked, scale highlight, progressbar progress, selection {
  background-image: none;
  background-color: $color-primary;
  color: #121212;
}
menu, popover, tooltip {
  background-color: $color-surface;
  color: $color-text;
  border: 1px solid $color-border;
  border-radius: $radius-lg;
  padding: 4px;
}
menuitem, modelbutton { border-radius: $radius-md; padding: 5px 9px; }
scale trough, scale highlight { border-radius: $radius-sm; }
*:focus { outline-color: $color-primary; }
"""


def render(tokens, dark):
    def properties(selector):
        block = re.search(re.escape(selector) + r'\s*\{([^}]*)\}', tokens)
        if not block:
            raise ValueError(selector)
        return dict(re.findall(r'--paje-([a-z-]+):\s*([^;]+);', block[1]))

    values = properties(':root')
    if not dark:
        values.update(properties('[data-theme="light"]'))

    def resolve(match):
        value = values[match[1]].strip()
        if not re.fullmatch(r'#[0-9a-fA-F]{6}|[0-9]+px', value):
            raise ValueError(value)
        return value

    variant = 'gtk-dark' if dark else 'gtk'
    base = f'@import url("resource:///org/gtk/libgtk/theme/Adwaita/{variant}.css");\n'
    return base + re.sub(r'\$([a-z-]+)', resolve, RULES)


def files(config, tokens):
    folder = config.parent / '.local/share/themes/Tribo/gtk-3.0'
    source = tokens.read_text()
    return {folder / 'gtk.css': render(source, False),
            folder / 'gtk-dark.css': render(source, True)}
