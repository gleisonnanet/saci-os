#!/bin/sh
# Capítulos 4 a 6: inicia pelo disco instalado, sem a ISO, com SSH em
# 127.0.0.1:2222 e a pasta shared/ exportada por 9P (mount_tag hostshare).
set -eu
. "$(dirname "$0")/comum.sh"
mkdir -p -m 700 "$LAB/shared"
exec qemu-system-x86_64 \
  -name "FreeBSD $VERSAO minimal" \
  -enable-kvm -machine q35,accel=kvm -cpu host -smp 2 -m 4G \
  -device virtio-vga \
  -drive file="$DISCO",if=virtio,format=qcow2 \
  -netdev user,id=net0,hostfwd=tcp:127.0.0.1:2222-:22 \
  -device virtio-net-pci,netdev=net0 \
  -virtfs local,path="$LAB/shared",mount_tag=hostshare,security_model=mapped-xattr \
  -boot order=c
