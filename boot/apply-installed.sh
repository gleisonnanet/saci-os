#!/bin/sh
# Explicit in-place update of the graphical boot assets; no partition changes.
set -eu
[ "$(id -u)" -eq 0 ] || { echo 'Root required.' >&2; exit 1; }
[ -f /etc/saci-desktop ] || { echo 'Not an installed Tribo system.' >&2; exit 1; }
src=$(cd "$(dirname "$0")" && pwd)
backup=/boot/tribo-backup
if [ ! -d "$backup" ]; then
    install -d -m 700 "$backup"
    cp -p /boot/loader.conf "$backup/loader.conf"
    if [ -f /boot/lua/local.lua ]; then cp -p /boot/lua/local.lua "$backup/local.lua"; fi
fi
if [ -f /boot/lua/local.lua ] && ! cmp -s /boot/lua/local.lua "$src/local.lua"; then
    echo 'An existing local.lua needs manual integration.' >&2
    exit 1
fi
install -d /boot/images/tribo
for image in logo installer boot shutdown menu; do
    install -m 644 "$src/images/$image.png" "/boot/images/tribo/$image.png"
done
if [ -d "$src/native" ]; then
    install -d /boot/images/tribo/native
    for image in "$src/native/"*.png; do
        install -m 644 "$image" /boot/images/tribo/native/
    done
fi
if [ -d "$src/native-menu" ]; then
    install -d /boot/images/tribo/menu
    for image in "$src/native-menu/"*.png; do
        install -m 644 "$image" /boot/images/tribo/menu/
    done
fi
for video in "$src/images/"*.mp4; do
    [ ! -f "$video" ] || install -m 644 "$video" /boot/images/tribo/
done
if [ -d "$src/native-video" ]; then
    install -d /boot/images/tribo/video
    for video in "$src/native-video/"*.mp4; do
        [ ! -f "$video" ] || install -m 644 "$video" /boot/images/tribo/video/
    done
fi
for module in gfx-tribo tribo local; do
    install -m 644 "$src/$module.lua" "/boot/lua/$module.lua"
done
# Preserve all unrelated loader settings (e.g. ZFS). Do not duplicate the block.
tmp=$(mktemp /boot/loader.conf.XXXXXX)
trap 'rm -f "$tmp"' EXIT
awk '/^# BEGIN TRIBO BOOT$/{skip=1;next} /^# END TRIBO BOOT$/{skip=0;next} !skip{print}' /boot/loader.conf > "$tmp"
printf '\n# BEGIN TRIBO BOOT\n' >> "$tmp"
cat "$src/loader.conf" >> "$tmp"
case "$(cat /etc/saci-lang 2>/dev/null || :)" in
  pt_BR*) echo 'tribo_locale="pt-BR"' >> "$tmp";;
  es_*) echo 'tribo_locale="es-ES"' >> "$tmp";;
esac
echo '# END TRIBO BOOT' >> "$tmp"
chmod 644 "$tmp"
mv "$tmp" /boot/loader.conf
echo 'Tribo Boot atualizado; configurações originais em /boot/tribo-backup.'
