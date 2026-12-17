#!/bin/sh
# Mount writable scratch space, start the API, then launch Firefox directly on Xorg.
if ! touch /tmp/.saci-writable-check 2>/dev/null; then
    /sbin/mount -t tmpfs -o mode=1777,size=1g tmpfs /tmp || exit 1
fi
rm -f /tmp/.saci-writable-check
# A tmpfs mount hides any directory created earlier by rc.local.
mkdir -p /tmp/bsdinstall_etc
TRIBO_BOOT_DIR=$(mktemp -d /tmp/tribo-boot.XXXXXX) || exit 1
export TRIBO_BOOT_DIR
# A interface administrativa fica em loopback. O assistente habilita HTTPS de instalação separadamente.
if [ -f /etc/saci-desktop ]; then
    rm -f /var/run/tribo-session-active /var/run/tribo-switch-request
    mkdir -p /mnt/saci-apps /var/db/saci-webapps
    case "$(/sbin/sysctl -n kern.vm_guest 2>/dev/null)" in
    kvm|qemu)
        if ! mount | grep -q ' on /mnt/saci-apps '; then
            /sbin/kldload -n virtio_p9fs 2>/dev/null || :
            /usr/bin/timeout -k 1 3 /sbin/mount -t p9fs -o ro saciapps /mnt/saci-apps 2>>/tmp/saci-apps.log || :
        fi
        # Na VM de desenvolvimento, os arquivos compartilhados substituem a
        # interface instalada durante esta inicialização. A montagem é volátil.
        dev=/mnt/saci-apps/paje-dev
        root=/usr/local/share/saci-installer
        for pair in "terminal:$root/grafico/terminal" "desktop:$root/ui/app/paje" "tokens:$root/ui/paje-ui/css"; do
            source="$dev/${pair%%:*}"
            destination="${pair#*:}"
            if [ -r "$source/revision.json" ] && [ -d "$destination" ]; then
                /sbin/mount -t nullfs -o ro "$source" "$destination" >>/tmp/saci-apps.log 2>&1 || :
            fi
        done
        # Seed the development registry once, only when the host supplies a list.
        registry=/var/db/saci-webapps
        share=/mnt/saci-apps
        if [ -r "$share/apps-vinculados.txt" ] && [ ! -e "$registry/.dev-inicializado" ]; then
            (
                set -e
                while IFS= read -r app || [ -n "$app" ]; do
                    case "$app" in ''|paje|loja|[!a-z]*|*[!a-z0-9-]*) continue ;; esac
                    [ ${#app} -le 48 ] || continue
                    [ -f "$share/app/$app/index.html" ] || exit 1
                    touch "$registry/$app.link"
                done < "$share/apps-vinculados.txt"
                touch "$registry/.dev-inicializado"
            ) || echo 'Registro de desenvolvimento incompleto' >>/tmp/saci-apps.log
        fi
        ;;
    esac
    if [ -f /var/db/tribo-volumes.json ]; then
        /usr/local/bin/python3.12 /usr/local/share/saci-installer/volumes.py >>/tmp/saci-apps.log 2>&1 &
    fi
    /usr/sbin/chroot -u nobody -g nobody / /usr/local/bin/uvicorn webapps:static \
        --app-dir /usr/local/share/saci-installer --host 127.0.0.1 --port 8001 >>/tmp/saci-apps.log 2>&1 &
fi
video=''
# A session reload must not switch an active DRM framebuffer to scfb.
# Only reuse a pending KMS selection from this kernel boot.
bootid=$(sysctl -n kern.boottime | awk '{print $4}' | tr -cd '0-9')
if [ -f /etc/saci-desktop ] && [ -c /dev/dri/card0 ] && [ -n "$bootid" ] &&
   [ "$(cat /var/db/tribo-video-attempt 2>/dev/null)" = "{\"reason\":\"driver\",\"boot\":\"$bootid\"}" ]; then
    video=kms
    echo '{}' > "$TRIBO_BOOT_DIR/av-test"
elif [ -f /etc/saci-desktop ] && [ -f /etc/tribo-video.json ] && [ ! -e /var/db/tribo-video-attempt ]; then
    # A failed GPU initialization must not force the same driver on the next boot.
    printf '{"reason":"driver","boot":"%s"}\n' "$bootid"  >/var/db/tribo-video-attempt
    video=$(/usr/local/bin/python3.12 /usr/local/share/saci-installer/tribo_video.py activate 2>>/var/log/tribo-video.log) || video=''
    if [ -n "$video" ]; then
        echo '{}' > "$TRIBO_BOOT_DIR/av-test"
    else
        rm -f /var/db/tribo-video-attempt
    fi
fi
api_host=127.0.0.1
[ ! -f /etc/saci-desktop ] || api_host=0.0.0.0
while :; do
if [ -f /etc/saci-desktop ] && [ -z "$video" ]; then
    if [ -c /dev/dri/card0 ]; then
        video=kms
    elif [ -c /dev/nvidia0 ]; then
        video=nvidia
    fi
fi
ulimit -c 0
HOME=$(mktemp -d /tmp/tribo-xinit.XXXXXX) || exit 1
export HOME
export XAUTHORITY="$HOME/.Xauthority"
install -m 600 /dev/null "$XAUTHORITY"
if [ -f /etc/saci-desktop ]; then
    /bin/sh /usr/local/share/saci-installer/tribo_lan.rc || exit 1
    /usr/local/bin/python3.12 /usr/local/share/saci-installer/tribo_server.py >>/tmp/saci-installer.log 2>&1 &
else
    /usr/local/bin/uvicorn main:app --app-dir /usr/local/share/saci-installer --no-proxy-headers --host "$api_host" --port 8000 >>/tmp/saci-installer.log 2>&1 &
fi
api_pid=$!
if [ -f "$TRIBO_BOOT_DIR/av-test" ] && [ -z "${av_started:-}" ]; then
    av_started=yes
    /usr/local/bin/python3.12 /usr/local/share/saci-installer/tribo_av.py >> /tmp/saci-installer.log 2>&1 &
fi
echo "$api_pid" >/tmp/saci-installer-api.pid
config=/usr/local/share/saci-installer/xorg-bios.conf
set --
if [ "$(sysctl -n machdep.bootmethod 2>/dev/null || :)" = UEFI ]; then
    config=/usr/local/share/saci-installer/xorg-uefi.conf
    set -- -background none
fi
firmware_config=$config
case "$video" in
    kms) config=/usr/local/share/saci-installer/xorg-kms.conf ;;
    nvidia|qxl|vmware)
        config="$TRIBO_BOOT_DIR/video.conf"
        printf 'Section "Device"\n Identifier "Tribo"\n Driver "%s"\nEndSection\n' "$video" >"$config"
        ;;
esac
start_graphics() {
    /usr/local/bin/xinit /usr/local/share/saci-installer/saci-xsession.sh -- /usr/local/bin/Xorg :0 -config "$config" "$@" vt1 -keeptty -nolisten tcp -s 0 -logfile /tmp/saci-xorg.log >>/tmp/saci-xinit.log 2>&1
}
start_graphics "$@"
status=$?
if [ "$status" -ne 0 ] && [ "$config" != "$firmware_config" ]; then
    config=$firmware_config
    start_graphics "$@"
    status=$?
fi
[ -f /var/run/tribo-switch-request ] || break
rm -f /var/run/tribo-session-active /var/run/tribo-switch-request
kill "$api_pid" 2>/dev/null
wait "$api_pid" 2>/dev/null
export TRIBO_REQUIRE_LOGIN=1
done
if [ "$status" -ne 0 ]; then
    printf "\nTribo OS: graphical startup failed (%s).\n" "$status" > /dev/console
    tail -n 40 /tmp/saci-xinit.log > /dev/console 2>/dev/null || :
fi
exit "$status"
