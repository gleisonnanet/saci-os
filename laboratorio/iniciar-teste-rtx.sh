#!/bin/sh
set -eu
dir="${XDG_STATE_HOME:-$HOME/.local/state}/saci"
mkdir -p "$dir"
exec >"$dir/arranque-rtx.log" 2>&1
[ "$(basename "$(readlink /sys/bus/pci/devices/0000:01:00.0/driver)")" = vfio-pci ] || { echo 'RTX ainda fora do VFIO'; exit 1; }
/storage/fast/Linux/start-vm.sh --nvidia
rm -f "${XDG_CONFIG_HOME:-$HOME/.config}/autostart/saci-teste-rtx.desktop"
