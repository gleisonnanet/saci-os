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
. /usr/local/share/saci-installer/tribo-xorg-recovery.sh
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
loaded_video_mode()
{
    local known
    known=$(cat "$tribo_video_state/tribo-xorg-last-good" 2>/dev/null)
    case "$known" in
        kms) [ ! -c /dev/dri/card0 ] || printf '%s\n' kms ;;
        nvidia) [ ! -c /dev/nvidia0 ] || printf '%s\n' nvidia ;;
    esac
}

if [ -f /etc/saci-desktop ]; then
    attempt=/var/db/tribo-video-attempt
    bootid=$(sysctl -n kern.boottime | awk '{print $4}' | tr -cd '0-9')
    if /bin/kenv -q tribo_video_basic >/dev/null 2>&1; then
        video=firmware
    elif [ -f /var/db/tribo-nvidia-trial.json ]; then
        printf '{"reason":"driver","boot":"%s"}\n' "$bootid" >"$attempt"
        video=$(/usr/local/bin/python3.12 "$tribo_graphics_runtime/tribo_video.py" nvidia-trial 2>>/var/log/tribo-video.log) || video=''
        if [ "$video" = nvidia ]; then
            echo '{}' >"$TRIBO_BOOT_DIR/av-test"
        else
            tribo_video_quarantine nvidia
            printf '{"reason":"O módulo NVIDIA não iniciou. Vídeo básico preservado."}\n' >"$attempt"
            video=firmware
        fi
    elif [ -f "$attempt" ]; then
        if [ -n "$bootid" ] && [ "$(cat "$attempt")" = "{\"reason\":\"driver\",\"boot\":\"$bootid\"}" ]; then
            video=$(loaded_video_mode)
            if [ -n "$video" ] && ! tribo_video_blocked "$video"; then
                echo '{}' >"$TRIBO_BOOT_DIR/av-test"
            fi
        else
            video=firmware
            previous=$(cat "$tribo_video_state/tribo-xorg-last-good" 2>/dev/null)
            if tribo_video_mode_valid "$previous" && [ "$previous" != firmware ] && ! tribo_video_blocked "$previous"; then
                restored=$(/usr/local/bin/python3.12 "$tribo_graphics_runtime/tribo_video.py" activate "$previous" 2>>/var/log/tribo-video.log)
                [ "$restored" != "$previous" ] || video=$previous
            fi
        fi
    elif [ -f /etc/tribo-video.json ]; then
        printf '{"reason":"driver","boot":"%s"}
' "$bootid" >"$attempt"
        video=$(/usr/local/bin/python3.12 "$tribo_graphics_runtime/tribo_video.py" activate 2>>/var/log/tribo-video.log) || video=''
        if [ -n "$video" ]; then
            echo '{}' >"$TRIBO_BOOT_DIR/av-test"
        else
            rm -f "$attempt"
        fi
    fi
else
    video=firmware
fi
api_host=127.0.0.1
[ ! -f /etc/saci-desktop ] || api_host=0.0.0.0
while :; do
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
echo "$api_pid" >/tmp/saci-installer-api.pid
firmware_config=$tribo_graphics_runtime/xorg-bios.conf
set --
if [ "$(sysctl -n machdep.bootmethod 2>/dev/null || :)" = UEFI ]; then
    firmware_config=$tribo_graphics_runtime/xorg-uefi.conf
    set -- -background none
fi
firmware_configs=$TRIBO_BOOT_DIR/xorg-basic.d
nvidia_configs=$TRIBO_BOOT_DIR/xorg-nvidia.d
mkdir -p "$nvidia_configs"
mkdir -p "$firmware_configs"
if [ -r /usr/local/etc/X11/xorg.conf.d/90-saci-keyboard.conf ]; then
    cp /usr/local/etc/X11/xorg.conf.d/90-saci-keyboard.conf "$firmware_configs/"
    cp /usr/local/etc/X11/xorg.conf.d/90-saci-keyboard.conf "$nvidia_configs/"
fi
if [ -f /usr/local/etc/libmap.d/nvidia.conf ]; then
    printf 'Section "Module"\n Disable "glx"\nEndSection\n' >"$firmware_configs/99-tribo-no-glx.conf"
fi

start_graphics() {
    if [ -f /etc/saci-desktop ]; then
        case "$TRIBO_VIDEO_MODE" in
            firmware) set -- -configdir "$firmware_configs" -modulepath /usr/local/lib/xorg/modules "$@" ;;
            nvidia) set -- -configdir "$nvidia_configs" "$@" ;;
        esac
    fi
    /usr/local/bin/xinit "$tribo_graphics_runtime/saci-xsession.sh" -- /usr/local/bin/Xorg :0 -config "$config" "$@" vt1 -keeptty -nolisten tcp -s 0 -logfile /tmp/saci-xorg.log >>/tmp/saci-xinit.log 2>&1
}

previous=$(cat "$tribo_video_state/tribo-xorg-last-good" 2>/dev/null)
candidates=$(tribo_video_candidates "$video" "$previous")
recovery_mode=
status=1
for mode in $candidates; do
    TRIBO_VIDEO_MODE=$mode
    TRIBO_X_ATTEMPT=$(mktemp -d "$TRIBO_BOOT_DIR/xorg.XXXXXX") || break
    export TRIBO_VIDEO_MODE TRIBO_X_ATTEMPT
    touch "$TRIBO_X_ATTEMPT/active"
    printf '%s
' "$mode" >"$TRIBO_BOOT_DIR/x-mode"
    case "$mode" in
        firmware) config=$firmware_config ;;
        kms) config=$tribo_graphics_runtime/xorg-kms.conf ;;
        nvidia)
            config="$TRIBO_X_ATTEMPT/video.conf"
            /usr/local/bin/python3.12 "$tribo_graphics_runtime/tribo_video.py" nvidia-xorg >"$config" 2>>/var/log/tribo-video.log || config=''
            ;;
        qxl|vmware)
            config="$TRIBO_X_ATTEMPT/video.conf"
            printf 'Section "Device"
 Identifier "Tribo"
 Driver "%s"
EndSection
' "$mode" >"$config"
            ;;
    esac
    if [ "$mode" = "$video" ] && [ "$mode" != firmware ] && [ -f "$TRIBO_BOOT_DIR/av-test" ]; then
        /usr/local/bin/python3.12 "$tribo_graphics_runtime/tribo_av.py" >>/tmp/saci-installer.log 2>&1 &
    else
        rm -f "$TRIBO_BOOT_DIR/av-test"
    fi
    printf '
Tribo: iniciando Xorg (%s)
' "$mode" >>/tmp/saci-xinit.log
    [ -n "$config" ] && start_graphics "$@"
    status=$?
    rm -f "$TRIBO_X_ATTEMPT/active" "$TRIBO_BOOT_DIR/av-test"
    if [ -f /var/run/tribo-switch-request ] ||
       { [ "$status" -eq 0 ] && [ -f "$TRIBO_X_ATTEMPT/started" ]; }; then
        break
    fi
    [ "$status" -ne 0 ] || status=1
    if [ -f /etc/saci-desktop ]; then
        (umask 077; printf '\n%s — Xorg (%s), código %s\n' "$(date -Iseconds)" "$mode" "$status";
            [ -z "$config" ] || tail -n 80 /tmp/saci-xorg.log 2>/dev/null) >>/var/log/tribo-xorg-failure.log
    fi
    if [ ! -f /etc/saci-desktop ] || [ "$mode" = firmware ]; then
        break
    fi
    recovery_mode=$mode
    tribo_video_quarantine "$mode"
    printf '{"reason":"Xorg falhou em %s; restaurando o vídeo."}
' "$mode" >"$attempt"
    if [ -f /var/run/tribo-session-active ]; then
        export TRIBO_REQUIRE_LOGIN=1
    fi
    rm -f /var/run/tribo-session-active
done
if [ ! -f /var/run/tribo-switch-request ]; then
    if [ "$status" -ne 0 ] && [ -n "$recovery_mode" ]; then
        tribo_video_reboot_once "$recovery_mode" || :
    fi
    break
fi
switch=$(cat /var/run/tribo-switch-request)
case "$switch" in
    driver:kms|driver:nvidia)
        video=${switch#driver:}
        printf '{"reason":"driver","boot":"%s"}
' "$bootid" >"$attempt"
        echo '{}' >"$TRIBO_BOOT_DIR/av-test"
        ;;
esac
rm -f /var/run/tribo-session-active /var/run/tribo-switch-request
kill "$api_pid" 2>/dev/null
wait "$api_pid" 2>/dev/null
export TRIBO_REQUIRE_LOGIN=1
done
if [ "$status" -ne 0 ]; then
    printf '\nTribo OS: graphical startup failed (%s).\n' "$status" >>/tmp/saci-xinit.log
    if [ "$(/bin/kenv -q boot_verbose 2>/dev/null)" = YES ]; then
        tail -n 40 /tmp/saci-xinit.log > /dev/console 2>/dev/null || :
    fi
fi
exit "$status"
