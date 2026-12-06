#!/bin/sh
# Capítulo 8: instala uma ISO do Saci OS em um disco de teste NOVO.
# O instalador só grava em um disco com o serial SACI-LAB-EMPTY e sem partições.
# Uso: laboratorio/testar-iso-saci.sh caminho/da/saci.iso [disco.qcow2]
set -eu
. "$(dirname "$0")/comum.sh"
ISO_SACI=${1:?Informe o caminho da ISO do Saci OS}
ALVO=${2:-$LAB/saci-teste.qcow2}
if [ -e "$ALVO" ]; then
    echo "$ALVO já existe. Para reiniciar pelo disco instalado, use:" >&2
    echo "  qemu-system-x86_64 ... -drive file=$ALVO (sem -cdrom)" >&2
    exit 1
fi
qemu-img create -f qcow2 "$ALVO" 64G
exec qemu-system-x86_64 \
  -name "Saci OS · teste de instalação" \
  -machine q35,accel=kvm -cpu host -m 4G -smp 4 \
  -device virtio-vga,xres=1920,yres=1080 \
  -drive file="$ALVO",format=qcow2,if=none,id=alvo \
  -device virtio-blk-pci,drive=alvo,serial=SACI-LAB-EMPTY \
  -cdrom "$ISO_SACI" -boot order=c,once=d \
  -device qemu-xhci -device usb-tablet \
  -nic none \
  -display gtk
