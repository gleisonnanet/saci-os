#!/bin/sh
# BIOS/UEFI + UFS root + ZFS personal storage, with verified GitHub packages.
set -eu
# Package hooks inside the target also use tools from /usr/local.
export PATH=/sbin:/bin:/usr/sbin:/usr/bin:/usr/local/sbin:/usr/local/bin
mode=${1:?Missing confirmed disk plan}
disk=${2:?Missing target}
identity=${3:?Missing target identity}
check_target() {
    /usr/local/bin/python3.12 /usr/local/share/saci-installer/install_targets.py "$disk" "$identity" || {
        echo "Selected disk is unavailable, in use or changed: $disk" >&2
        exit 2
    }
}
check_target
homefs=zfs
pool=tribohome
esp=no
case "$mode" in
    erase)
        # A confirmed erase supports both empty and previously partitioned lab disks.
        ;;
    preserve|preserve_workspace)
        # Only the exact three-partition layout produced by this installer.
        labels=$(gpart show -l "$disk" | awk '$3 == 2 || $3 == 3 {print $3 ":" $4}')
        types=$(gpart show "$disk" | awk '$1 != "=>" && $3 ~ /^[0-9]+$/ {print $3 ":" $4}' | sort -n)
        case "$types" in
            *"$(printf '\n4:efi')") esp=yes; types=$(printf '%s\n' "$types" | sed '/^4:efi$/d');;
        esac
        # Legacy BIOS layouts are preserved, but cannot be installed in EFI mode
        # without an existing system partition.
        if [ "$(sysctl -n machdep.bootmethod 2>/dev/null || :)" = UEFI ] && [ "$esp" = no ]; then
            echo 'A partição EFI está ausente; não é seguro preservar esta instalação em modo UEFI.' >&2
            exit 2
        fi
        [ "$labels" = "$(printf '2:saciroot\n3:sacihome')" ] || exit 2
        case "$types" in
            "$(printf '1:freebsd-boot\n2:freebsd-ufs\n3:freebsd-ufs')") homefs=ufs ;;
            "$(printf '1:freebsd-boot\n2:freebsd-ufs\n3:freebsd-zfs')") homefs=zfs ;;
            *) echo 'No matching Saci home layout.' >&2; exit 2 ;;
        esac
        [ "$(fstyp -u "/dev/${disk}p3")" = "$homefs" ] || exit 2
        ;;
    *) exit 2 ;;
esac
[ "${4:-}" != --probe ] || exit 0
dist=/usr/freebsd-dist
echo "Verificando base.txz e kernel.txz"
for archive in base.txz kernel.txz; do
 expected=$(awk -v a="$archive" '$1==a {print $2}' "$dist/MANIFEST")
 [ "$(sha256 -q "$dist/$archive")" = "$expected" ] || exit 3
done
work=$(mktemp -d /tmp/saci-target.XXXXXX)
target="$work/root"
meta="$work/owners.json"
mkdir "$target"
pool_active=no
cleanup() {
    if [ -f "$meta" ]; then
        /usr/local/bin/python3.12 /usr/local/share/saci-installer/install_profile.py rollback "$target" "$meta" </dev/null || :
    fi
    if [ "$pool_active" = yes ]; then zpool export "$pool" || :; fi
    umount "$work/esp" 2>/dev/null || :
    rmdir "$work/esp" 2>/dev/null || :
    umount "$target/home" 2>/dev/null || :
    umount "$target" 2>/dev/null || :
    rmdir "$target" 2>/dev/null || :
    umount "$work/apps" 2>/dev/null || :
    rmdir "$work/apps" 2>/dev/null || :
    rm -f "$meta" "$work/zpool.cache"
    rmdir "$work" 2>/dev/null || :
}
trap cleanup EXIT
if [ "$homefs" = zfs ]; then
    kldstat -m zfs >/dev/null 2>&1 || kldload zfs
    if zpool list -H "$pool" >/dev/null 2>&1; then
        echo 'Pool tribohome já importado; instalação abortada.' >&2; exit 2
    fi
fi
profile=/usr/local/share/saci-installer/install_profile.py
if [ "$mode" != erase ]; then
    mount -r "/dev/${disk}p2" "$target"
    [ -d "$target/home" ] && [ ! -L "$target/home" ] || exit 2
    if [ "$homefs" = zfs ]; then
        zpool import -f -R "$target" -o readonly=on -d "/dev/${disk}p3" "$pool"
        pool_active=yes
        actual_home=$(zfs get -H -o value mountpoint "$pool")
        if [ "$actual_home" != "$target/home" ]; then
            echo "A home ZFS não foi montada no destino temporário esperado: $actual_home" >&2
            exit 2
        fi
    else
        mount -r "/dev/${disk}p3" "$target/home"
    fi
    echo "Conferindo a conta e os diretórios preservados"
    /usr/local/bin/python3.12 "$profile" preflight "$target" "$meta"
    if [ "$homefs" = zfs ]; then zpool export "$pool"; pool_active=no; else umount "$target/home"; fi
    umount "$target"
fi
mkdir "$work/apps"
mount -t tmpfs -o mode=0755,size=3g tmpfs "$work/apps"
/usr/local/bin/python3.12 /usr/local/share/saci-installer/install_github_apps.py "$work/apps"
echo "Preparando partições GPT"
if [ "$mode" = erase ]; then
    check_target
    if gpart show "$disk" >/dev/null 2>&1; then
        gpart destroy -F "$disk"
    fi
    gpart create -s gpt "$disk"
    gpart add -a 4k -s 512k -i 1 -t freebsd-boot "$disk"
    gpart add -a 1m -s 260m -i 4 -t efi -l triboefi "$disk"
    esp=yes
    disk_gb=$(diskinfo "/dev/$disk" | awk '{print int($3/1073741824)}')
    # Usa o valor escolhido pelo usuário no slider (TRIBO_ROOT_GB) dentro das travas de segurança
    max_safe=$((disk_gb - 8))
    if [ -n "${TRIBO_ROOT_GB:-}" ] && echo "$TRIBO_ROOT_GB" | grep -Eq '^[0-9]+$' && [ "$TRIBO_ROOT_GB" -ge 12 ] && [ "$TRIBO_ROOT_GB" -le "$max_safe" ]; then
        root_gb="$TRIBO_ROOT_GB"
    elif [ "$disk_gb" -ge 200 ]; then
        root_gb=$((disk_gb * 45 / 100))
        [ "$root_gb" -ge 96 ] || root_gb=96
        [ "$root_gb" -le 350 ] || root_gb=350
    elif [ "$disk_gb" -ge 100 ]; then
        root_gb=$((disk_gb * 50 / 100))
        [ "$root_gb" -ge 60 ] || root_gb=60
    elif [ "$disk_gb" -ge 40 ]; then
        root_gb=$((disk_gb * 50 / 100))
        [ "$root_gb" -ge 24 ] || root_gb=24
    else
        root_gb=$((disk_gb * 55 / 100))
        [ "$root_gb" -ge 16 ] || root_gb=16
    fi
    echo "Partição raiz (/ e /usr/tribo): ${root_gb} GiB de ${disk_gb} GiB"
    gpart add -a 1m -s "${root_gb}g" -i 2 -t freebsd-ufs -l saciroot "$disk"
    gpart add -a 1m -i 3 -t freebsd-zfs -l sacihome "$disk"
fi
gpart bootcode -b /boot/pmbr -p /boot/gptboot -i 1 "$disk"
echo "Formatando a partição do sistema"
newfs -U "/dev/${disk}p2"
mount "/dev/${disk}p2" "$target"
echo "Extraindo base.txz"
tar -xpf "$dist/base.txz" -C "$target"
echo "Extraindo kernel.txz"
tar -xpf "$dist/kernel.txz" -C "$target"
if [ "$esp" = yes ]; then
    echo "Configurando boot UEFI"
    if [ "$mode" = erase ]; then
        newfs_msdos -F 32 -c 4 -L TRIBOEFI "/dev/${disk}p4"
    fi
    mkdir "$work/esp"
    mount -t msdosfs "/dev/${disk}p4" "$work/esp"
    mkdir -p "$work/esp/EFI/BOOT"
    install -m 644 "$target/boot/loader.efi" "$work/esp/EFI/BOOT/BOOTX64.EFI"
    umount "$work/esp"
    rmdir "$work/esp"
fi
echo "Configurando Tribo Boot"
install -d "$target/boot/images" "$target/boot/lua"
install -m 644 /boot/images/saci-icone.png "$target/boot/images/"
install -m 644 /boot/lua/gfx-saci.lua "$target/boot/lua/"
install -d "$target/boot/images/tribo"
for image in logo installer boot shutdown menu; do
    install -m 644 "/boot/images/tribo/$image.png" "$target/boot/images/tribo/"
done
install -d "$target/boot/images/tribo/native"
for image in /boot/images/tribo/native/*.png; do
    install -m 644 "$image" "$target/boot/images/tribo/native/"
done
install -d "$target/boot/images/tribo/menu"
for image in /boot/images/tribo/menu/*.png; do
    install -m 644 "$image" "$target/boot/images/tribo/menu/"
done
for video in /boot/images/tribo/*.mp4; do
    [ ! -f "$video" ] || install -m 644 "$video" "$target/boot/images/tribo/"
done
if [ -d /boot/images/tribo/video ]; then
    install -d "$target/boot/images/tribo/video"
    for video in /boot/images/tribo/video/*.mp4; do
        [ ! -f "$video" ] || install -m 644 "$video" "$target/boot/images/tribo/video/"
    done
fi
for module in gfx-tribo tribo local; do
    install -m 644 "/boot/lua/$module.lua" "$target/boot/lua/"
done
cat /boot/tribo-loader.conf >> "$target/boot/loader.conf"
mkdir -p "$target/home"
printf '/dev/gpt/saciroot / ufs rw 1 1\n' > "$target/etc/fstab"
if [ "$homefs" = zfs ]; then
    echo "Preparando armazenamento ZFS"
    if [ "$mode" = erase ]; then
        zpool create -f -R "$target" -o ashift=12 -O mountpoint=/home -O compression=off "$pool" "/dev/${disk}p3"
    else
        zpool import -f -R "$target" -d "/dev/${disk}p3" "$pool"
    fi
    pool_active=yes
    printf 'zfs_load="YES"\n' >> "$target/boot/loader.conf"
    mkdir -p "$target/etc/zfs"
    printf 'zfs_enable="YES"\n' >> "$target/etc/rc.conf"
else
    mount "/dev/${disk}p3" "$target/home"
    printf '/dev/gpt/sacihome /home ufs rw 2 2\n' >> "$target/etc/fstab"
fi
touch "$target/etc/rc.conf"
install -m 644 /etc/tribo-rc-silent.sh "$target/etc/tribo-rc-silent.sh"
printf '\n. /etc/tribo-rc-silent.sh\n' >> "$target/etc/rc.conf"
echo 'FreeBSD base and kernel installed.'
echo "Configurando o desktop"
cp -a /usr/local/. "$target/usr/local/"
# Restore the standalone package database verified when building the ISO.
mkdir -p "$target/var/db/pkg"
install -m 644 "$dist/pkg-registry.sqlite" "$target/var/db/pkg/local.sqlite"
# Pacote FreeBSD da edição e libevent da mídia, disponíveis também sem rede.
(
    mount -t devfs devfs "$target/dev"
    trap 'umount "$target/dev"; for package in libuuid libublio fusefs-libs fusefs-libs3 libcaes libfsapfs libfshfs libfsxfs fusefs-befuse fusefs-lkl fusefs-ntfs fusefs-exfat ca_root_nss rclone tmux indexinfo libgpg-error libgcrypt libmtp fusefs-simple-mtpfs webcamd nss_mdns; do rm -f "$target/var/tmp/tribo-$package.pkg"; done' EXIT
    for package in libuuid libublio fusefs-libs fusefs-libs3 libcaes libfsapfs libfshfs libfsxfs fusefs-befuse fusefs-lkl fusefs-ntfs fusefs-exfat ca_root_nss rclone tmux indexinfo libgpg-error libgcrypt libmtp fusefs-simple-mtpfs webcamd nss_mdns; do
        if ! chroot "$target" /usr/local/sbin/pkg info -e "$package"; then
            install -m 644 "$dist/$package.pkg" "$target/var/tmp/tribo-$package.pkg"
            chroot "$target" /usr/local/sbin/pkg add "/var/tmp/tribo-$package.pkg"
        fi
    done
    echo "Instalando o ambiente de renderização gráfica do Tribo"
    mkdir -p "$target/var/tmp/tribo-graphical"
    /usr/local/bin/python3.12 - "$dist/graphical/manifest.json" <<'PYTHON' > "$target/var/tmp/tribo-graphical/ordem"
import json,re,sys
for package in json.load(open(sys.argv[1]))['packages']:
    name,file=package['name'],package['file']
    if not re.fullmatch(r'[A-Za-z0-9_.+,-]+',name) or not re.fullmatch(r'[A-Za-z0-9_.+,-]+[.]pkg',file):
        raise ValueError('Nome inválido no manifesto')
    print(name,file)
PYTHON
    while read -r name file; do
        if ! chroot "$target" /usr/local/sbin/pkg info -e "$name"; then
            install -m 644 "$dist/graphical/$file" "$target/var/tmp/tribo-graphical/$file"
            chroot "$target" /usr/local/sbin/pkg add "/var/tmp/tribo-graphical/$file"
            rm -f "$target/var/tmp/tribo-graphical/$file"
        fi
    done < "$target/var/tmp/tribo-graphical/ordem"
    rm -rf "$target/var/tmp/tribo-graphical"
    echo "Detectando controladores de vídeo"
    /usr/local/bin/python3.12 /usr/local/share/saci-installer/tribo_video.py "$target" "$dist/video" || echo "Vídeo básico mantido. Confira o registro de instalação."
    test -x "$target/usr/local/bin/xpra"
    test -x "$target/usr/local/bin/Xvfb"
    chroot "$target" /usr/local/bin/python3.12 -c 'import websockets'
    printf 'cuse_load="YES"\nfusefs_load="YES"\n' >> "$target/boot/loader.conf"

)
/bin/sh /usr/local/share/saci-installer/tribo-services.sh "$target"
cp -p /etc/rc.d/saci_kiosk "$target/etc/rc.d/"

# Estrutura unificada /usr/tribo com symlinks relativos (funcionam dentro de $target e no boot real).
DISTRO_ROOT=/usr/tribo
install -d -m 755 "$target$DISTRO_ROOT/core/routes" "$target$DISTRO_ROOT/frontend" "$target$DISTRO_ROOT/apps" "$target$DISTRO_ROOT/services" "$target/var/log/tribo-apps"
if [ -d "$target/usr/local/share/saci-installer" ] && [ ! -L "$target/usr/local/share/saci-installer" ]; then
    cp -a "$target/usr/local/share/saci-installer/." "$target$DISTRO_ROOT/core/"
    if [ -d "$target$DISTRO_ROOT/core/ui" ] && [ ! -L "$target$DISTRO_ROOT/core/ui" ]; then
        cp -a "$target$DISTRO_ROOT/core/ui/." "$target$DISTRO_ROOT/frontend/"
        rm -rf "$target$DISTRO_ROOT/core/ui"
        ln -s ../frontend "$target$DISTRO_ROOT/core/ui"
    fi
    rm -rf "$target/usr/local/share/saci-installer"
    ln -s ../../tribo/core "$target/usr/local/share/saci-installer"
fi
rm -rf "$target/var/db/saci-webapps"
ln -s ../../usr/tribo/apps "$target/var/db/saci-webapps"
echo "Instalando os aplicativos do GitHub no disco preparado"
cp -a "$work/apps/." "$target$DISTRO_ROOT/apps/"
/usr/local/bin/python3.12 "$profile" apply "$target" "$meta"
if [ "$homefs" = zfs ]; then
    echo "Configurando compactação LZ4 das bibliotecas S3"
    # Only empty directories become datasets; preserved files are never hidden.
    for userhome in "$target"/home/*; do
        [ -d "$userhome/Workspace" ] && [ ! -L "$userhome" ] && [ ! -L "$userhome/Workspace" ] || continue
        userdir=$(basename "$userhome")
        case "$userdir" in *[!a-zA-Z0-9_-]*|'') continue ;; esac
        for library in Pictures Music Videos Documents Books Models3D; do
            directory="$userhome/Workspace/$library"
            dataset="$pool/${userdir}_${library}"
            if zfs list -H "$dataset" >/dev/null 2>&1; then
                actual_library=$(zfs get -H -o value mountpoint "$dataset")
                if [ "$actual_library" != "$target/home/$userdir/Workspace/$library" ]; then
                    echo "A biblioteca preservada está montada em local inesperado: $actual_library" >&2
                    exit 2
                fi
                zfs set compression=lz4 "$dataset"
                continue
            fi
            [ -d "$directory" ] && [ ! -L "$directory" ] || continue
            owner=$(stat -f '%u:%g' "$directory")
            if ! rmdir "$directory" 2>/dev/null; then
                echo "Preservando biblioteca existente sem migração: $directory"
                continue
            fi
            zfs create -o compression=lz4 -o mountpoint="/home/$userdir/Workspace/$library" "$dataset"
            chown "$owner" "$directory"
            chmod 700 "$directory"
        done
    done
    # Keep a copy of the cache after exporting the installation pool.
    zpool set cachefile="$work/zpool.cache" "$pool"
    install -m 600 "$work/zpool.cache" "$target/etc/zfs/zpool.cache"
    mkdir -p "$target/boot/zfs"
    install -m 600 "$work/zpool.cache" "$target/boot/zfs/zpool.cache"
fi
if [ -n "${TRIBO_BOOT_DIR:-}" ] && [ -f "$TRIBO_BOOT_DIR/paje-resolucao" ]; then
    install -m 600 "$TRIBO_BOOT_DIR/paje-resolucao" "$target/var/db/paje-resolucao"
fi
touch "$target/etc/saci-desktop"
# This remains a FreeBSD-based distribution; uname retains the kernel identity.
rm -f "$target/etc/os-release"
cat > "$target/etc/os-release" <<'RELEASE'
NAME="Tribo OS"
PRETTY_NAME="Tribo OS (FreeBSD)"
ID=tribo
ID_LIKE=freebsd
RELEASE
# Preserve FreeBSD's onifconsole serial login; UEFI may have no UART.
# Xorg owns ttyv0. Do not spawn a text login over the graphical handoff.
# Other virtual terminals remain available for native recovery.
sed -i '' '/^ttyv0[[:space:]]/s/[[:space:]]onifexists[[:space:]]/ off /' "$target/etc/ttys"
sed -i '' 's|http://127.0.0.1:8000/");|http://127.0.0.1:8000/desktop/");|' "$target/usr/local/share/saci-installer/saci-xsession.sh"
printf 'background_fsck="NO"\nfsck_y_enable="YES"\nwebcamd_enable="YES"\nwebcamd_group="video"\nsaci_kiosk_enable="YES"\nifconfig_DEFAULT="DHCP"\ndbus_enable="YES"\n' >> "$target/etc/rc.conf"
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
    printf 'sshd_enable="YES"\n' >> "$target/etc/rc.conf"
fi
echo "Configurando descoberta Bonjour, serviços locais e acesso de manutenção"
for pair in messagebus:556 avahi:558 triboai:559; do
    service_user=${pair%:*}
    service_id=${pair#*:}
    chroot "$target" pw groupshow "$service_user" >/dev/null 2>&1 || chroot "$target" pw groupadd "$service_user" -g "$service_id"
    chroot "$target" pw usershow "$service_user" >/dev/null 2>&1 || chroot "$target" pw useradd "$service_user" -u "$service_id" -g "$service_user" -d /nonexistent -s /usr/sbin/nologin -w no
done
runtime=/usr/local/share/saci-installer
chmod 755 "$target/usr/local/etc/rc.d"
for svc in tribo_code tribo_ai tribo_lfm2 tribo_caderno; do
    if [ -f "$runtime/$svc.rc" ]; then
        install -m 555 "$runtime/$svc.rc" "$target/usr/local/etc/rc.d/$svc"
    fi
done
if [ ! -s "$target/usr/local/etc/tribo-ai.key" ]; then
    install -d -m 755 "$target/usr/local/etc"
    (umask 037; /usr/bin/openssl rand -hex 32 > "$target/usr/local/etc/tribo-ai.key")
    chroot "$target" chown root:triboai /usr/local/etc/tribo-ai.key
    chmod 640 "$target/usr/local/etc/tribo-ai.key"
fi
libs="$target/usr/tribo/frontend/libs"
install -d -m 755 "$libs" "$target/usr/local/share/tribo"
rm -rf "$target/usr/local/share/tribo/libs"
ln -s ../../../tribo/frontend/libs "$target/usr/local/share/tribo/libs"
for lib in three.js litegraph.js; do
    tar --no-same-owner -xJf "$dist/$lib.txz" -C "$libs" || exit 1
done
install -m 644 "$dist/manifest.json" "$libs/manifest.json"
test -s "$libs/three.js/build/three.module.js" && test -s "$libs/litegraph.js/build/litegraph.js" || exit 1
install -m 644 "$runtime/tribo.service" "$target/usr/local/etc/avahi/services/tribo.service"
if [ ! -s "$key" ]; then
    sed -i '' '1i\
PermitRootLogin no\
AllowGroups wheel\
PasswordAuthentication yes
' "$target/etc/ssh/sshd_config"
fi
printf 'sshd_enable="YES"\navahi_daemon_enable="YES"\ntribo_code_enable="NO"\ntribo_ai_enable="NO"\ntribo_lfm2_enable="NO"\n' >> "$target/etc/rc.conf"
echo "Sincronizando o disco"
sync
if [ "$mode" = preserve_workspace ]; then
    /usr/local/bin/python3.12 "$profile" finalize "$target" "$meta" </dev/null
fi
install -m 644 /tmp/saci-install.log "$target/var/log/saci-install.log"
sync

if [ "$pool_active" = yes ]; then zpool export "$pool"; pool_active=no; fi
