#!/bin/sh
# In-place update of the Tribo Boot presentation, for the current installed VM.
# Does not reinstall or touch the user's partitions.
set -eu
[ "$(id -u)" -eq 0 ] && [ -f /etc/saci-desktop ] || exit 1
src=$(cd "$(dirname "$0")" && pwd)
runtime=/usr/local/share/saci-installer
backup=/boot/tribo-backup/runtime
install -d -m 700 "$backup"
for file in "$runtime/main.py" "$runtime/paje_screen.py" "$runtime/saci-xsession.sh" /usr/local/sbin/saci-boot-kiosk.sh /usr/local/etc/X11/xorg.conf.d/70-paje-qemu.conf; do
    name=$(basename "$file")
    [ -f "$backup/$name" ] || cp -p "$file" "$backup/$name"
done
install -m 644 "$src/boot_ready.py" "$runtime/boot_ready.py"
install -m 644 "$src/paje_screen.py" "$runtime/paje_screen.py"
install -m 644 "$src/splash.py" "$runtime/tribo-splash.py"
install -m 644 "$src/xorg-bios.conf" "$src/xorg-uefi.conf" "$runtime/"
install -m 755 "$src/saci-boot-kiosk.sh" /usr/local/sbin/saci-boot-kiosk.sh
install -m 755 "$src/saci-xsession.sh" "$runtime/saci-xsession.sh"
install -m 644 "$src/70-paje-qemu.conf" /usr/local/etc/X11/xorg.conf.d/70-paje-qemu.conf
/usr/local/bin/python3.12 - "$runtime/main.py" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]); text=p.read_text()
if 'app.include_router(boot_ready_router)' not in text:
    needle="app.mount('/',StaticFiles(directory=ui,html=True),name='ui')"
    if needle not in text: raise SystemExit('Cannot locate native static mount')
    p.write_text(text.replace(needle,"from boot_ready import router as boot_ready_router\napp.include_router(boot_ready_router)\n\n"+needle,1))
PY
if ! /usr/local/sbin/pkg info -e xf86-video-scfb; then
    /usr/local/sbin/pkg add "$src/xf86-video-scfb.pkg"
fi
/usr/local/bin/python3.12 -m py_compile "$runtime/boot_ready.py" "$runtime/tribo-splash.py" "$runtime/main.py"
echo 'Tribo Boot runtime atualizado.'
