#!/bin/sh
# Offline BIOS/UFS install on a fresh, explicitly tagged QEMU test disk.
set -eu
export PATH=/sbin:/bin:/usr/sbin:/usr/bin
disk=vtbd0
[ "$(sysctl -n kern.vm_guest)" = kvm ] || [ "$(kenv smbios.system.maker)" = QEMU ] || exit 2
[ "$(geom disk list "$disk" | awk '/ident:/ {print $2}')" = SACI-LAB-EMPTY ] || exit 2
[ -c "/dev/$disk" ] || exit 2
if gpart show "$disk" >/dev/null 2>&1; then echo 'Existing partitions; refusing to overwrite.' >&2; exit 2; fi
dist=/usr/freebsd-dist
echo "Verificando base.txz e kernel.txz"
for archive in base.txz kernel.txz; do
 expected=$(awk -v a="$archive" '$1==a {print $2}' "$dist/MANIFEST")
 [ "$(sha256 -q "$dist/$archive")" = "$expected" ] || exit 3
done
target=$(mktemp -d /tmp/saci-target.XXXXXX)
trap 'umount "$target/home" 2>/dev/null || :; umount "$target" 2>/dev/null || :; rmdir "$target" 2>/dev/null || :' EXIT
echo "Criando partições GPT"
gpart create -s gpt "$disk"
gpart add -a 4k -s 512k -t freebsd-boot "$disk"
gpart add -a 1m -s 12g -t freebsd-ufs -l saciroot "$disk"
gpart add -a 1m -t freebsd-ufs -l sacihome "$disk"
gpart bootcode -b /boot/pmbr -p /boot/gptboot -i 1 "$disk"
echo "Formatando o sistema e a partição /home"
newfs -U /dev/gpt/saciroot
newfs -U /dev/gpt/sacihome
mount /dev/gpt/saciroot "$target"
echo "Extraindo base.txz"
tar -xpf "$dist/base.txz" -C "$target"
echo "Extraindo kernel.txz"
tar -xpf "$dist/kernel.txz" -C "$target"
echo "Aplicando a marca Saci ao carregador do disco"
install -d "$target/boot/images" "$target/boot/lua"
install -m 644 /boot/images/saci-icone.png "$target/boot/images/"
install -m 644 /boot/lua/gfx-saci.lua "$target/boot/lua/"
cat >> "$target/boot/loader.conf" <<'CONFIG'
loader_brand="saci"
loader_logo="none"
loader_menu_title="Saci OS"
CONFIG
mkdir -p "$target/home"
mount /dev/gpt/sacihome "$target/home"
printf '/dev/gpt/saciroot / ufs rw 1 1\n/dev/gpt/sacihome /home ufs rw 2 2\n' > "$target/etc/fstab"
printf 'hostname="saci-lab"\n' > "$target/etc/rc.conf"
echo 'FreeBSD base and kernel installed.'
echo "Copiando o ambiente gráfico e os aplicativos"
cp -a /usr/local/. "$target/usr/local/"
cp -p /etc/rc.d/saci_kiosk "$target/etc/rc.d/"
chroot "$target" pw useradd kiosk -m -d /home/kiosk -s /usr/sbin/nologin -w no
touch "$target/etc/saci-desktop"
sed -i '' 's|http://127.0.0.1:8000/");|http://127.0.0.1:8000/desktop/");|' "$target/usr/local/share/saci-installer/saci-xsession.sh"
printf 'saci_kiosk_enable="YES"\n' >> "$target/etc/rc.conf"
# O base.txz traz root sem senha. Sem uma senha escolhida pelo usuário,
# o login de root fica desativado; o modo single-user continua disponível.
chroot "$target" pw usermod -n root -w no
# Conta de desenvolvimento opcional: só é criada se quem gera a ISO copiar a
# PRÓPRIA chave pública para developer.pub. O repositório não traz chave alguma.
key=/usr/local/share/saci-installer/developer.pub
if [ -s "$key" ]; then
    ssh-keygen -lf "$key" >/dev/null
    chroot "$target" pw useradd sacidev -m -d /home/sacidev -s /bin/sh -w no
    chroot "$target" install -d -m 700 -o sacidev -g sacidev /home/sacidev/.ssh
    cp "$key" "$target/home/sacidev/.ssh/authorized_keys"
    chroot "$target" chown sacidev:sacidev /home/sacidev/.ssh/authorized_keys
    chmod 600 "$target/home/sacidev/.ssh/authorized_keys"
    sed -i '' '1i\
PermitRootLogin no\
PasswordAuthentication no\
KbdInteractiveAuthentication no\
AllowUsers sacidev
' "$target/etc/ssh/sshd_config"
    printf 'sshd_enable="YES"\nifconfig_vtnet0="DHCP"\n' >> "$target/etc/rc.conf"
fi
echo "Sincronizando o disco"
sync
install -m 644 /tmp/saci-install.log "$target/var/log/saci-install.log"
sync
