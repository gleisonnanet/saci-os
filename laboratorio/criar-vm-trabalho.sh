#!/bin/sh
# Capítulo 3: cria o disco de 40 GiB e inicia o instalador do FreeBSD pela ISO.
set -eu
. "$(dirname "$0")/comum.sh"
if [ -e "$DISCO" ]; then
    echo "$DISCO já existe. Para iniciar pelo disco, use iniciar-vm-trabalho.sh." >&2
    exit 1
fi
qemu-img create -f qcow2 "$DISCO" 40G
exec qemu-system-x86_64 \
  -name "FreeBSD $VERSAO minimal" \
  -enable-kvm -machine q35,accel=kvm -cpu host -smp 2 -m 4G \
  -device virtio-vga \
  -drive file="$DISCO",if=virtio,format=qcow2 \
  -cdrom "$ISO" \
  -netdev user,id=net0 -device virtio-net-pci,netdev=net0 \
  -boot order=d
