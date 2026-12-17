#!/bin/sh
# Capítulo 8: instala uma ISO do Saci OS no disco de teste reutilizável.
# O instalador só grava em um disco com o serial SACI-LAB-EMPTY e sem partições.
# Uso: laboratorio/testar-iso-saci.sh caminho/da/saci.iso [disco.qcow2]
set -eu
. "$(dirname "$0")/comum.sh"
ISO_SACI=${1:?Informe o caminho da ISO do Saci OS}
ALVO=${2:-$(dirname "$LAB")/saci-teste.qcow2}
exec 9>"$ALVO.lock"
flock -n 9 || { echo "A VM está em uso." >&2; exit 1; }
[ -f "$ISO_SACI" ] || { echo "ISO ausente: $ISO_SACI" >&2; exit 1; }
if [ ! -e "$ALVO" ]; then
    qemu-img create -f qcow2 "$ALVO" 64G
fi
mkdir -p "$LAB/apps"
exec qemu-system-x86_64 \
  -name "Saci OS · teste de instalação" \
  -machine q35,accel=kvm -cpu host -m 4G -smp 4 \
  -device virtio-vga,xres=1920,yres=1080 \
  -drive file="$ALVO",format=qcow2,if=none,id=alvo \
  -device virtio-blk-pci,drive=alvo,serial=SACI-LAB-EMPTY \
  -cdrom "$ISO_SACI" -boot order=c,once=d \
  -virtfs "local,path=$LAB/apps,mount_tag=saciapps,security_model=none,readonly=on" \
    -device qemu-xhci -device usb-tablet \
  -nic user,model=virtio-net-pci \
  -display gtk
