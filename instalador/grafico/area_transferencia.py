"""Texto entre o desktop local e o Firefox da mesma conta. Sem histórico ou rede."""
import os
import sys


def main(desktop, authority):
    if os.geteuid()==0 or not desktop.startswith(':') or desktop==os.environ.get('DISPLAY'):
        return 1
    os.environ["GDK_BACKEND"]="x11"
    import gi
    gi.require_version('Gtk','3.0')
    gi.require_version('Gdk','3.0')
    from gi.repository import Gdk, Gtk
    app=Gdk.Display.get_default()
    if not app:
        return 1
    os.environ['XAUTHORITY']=authority
    host=Gdk.Display.open(desktop)
    if not host:
        return 1
    selection=Gdk.SELECTION_CLIPBOARD
    local=Gtk.Clipboard.get_for_display(host,selection)
    guest=Gtk.Clipboard.get_for_display(app,selection)
    revision=0

    def changed(source,event,dest):
        nonlocal revision
        if event and event.owner and event.owner.get_window_type()!=Gdk.WindowType.FOREIGN:
            return
        revision+=1
        version=revision

        def received(clipboard,text):
            if version!=revision:
                return
            if text and len(text.encode('utf-8'))<=1048576:
                dest.set_text(text,-1)
            else:
                dest.clear()

        source.request_text(received)

    local.connect('owner-change',changed,guest)
    guest.connect('owner-change',changed,local)
    changed(local,None,guest)
    Gtk.main()


if __name__=='__main__':
    sys.exit(main(*sys.argv[1:]))
