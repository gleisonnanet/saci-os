# Shared video boot state. Only the graphical launcher writes its own attempts.
tribo_video_state=/var/db
tribo_graphics_runtime=/usr/local/share/saci-installer

tribo_video_mode_valid()
{
    case "$1" in firmware|kms|nvidia|qxl|vmware) return 0 ;; *) return 1 ;; esac
}

tribo_video_blocked()
{
    [ "$1" != firmware ] && grep -Fxq "$1" "$tribo_video_state/tribo-xorg-quarantine" 2>/dev/null
}

tribo_video_remember()
{
    tribo_video_mode_valid "$1" || return 1
    local saved
    saved=$(mktemp "$tribo_video_state/.tribo-xorg-last-good.XXXXXX") || return 1
    if printf '%s\n' "$1" >"$saved" && mv -f "$saved" "$tribo_video_state/tribo-xorg-last-good"; then
        rm -f "$tribo_video_state/tribo-xorg-safe-reboot"
    else
        rm -f "$saved"
        return 1
    fi
}

tribo_video_quarantine()
{
    if tribo_video_mode_valid "$1" && [ "$1" != firmware ] && ! tribo_video_blocked "$1"; then
        (umask 077; printf '%s\n' "$1" >>"$tribo_video_state/tribo-xorg-quarantine")
    fi
}

tribo_video_candidates()
{
    local requested previous
    requested=$1
    previous=$2
    if tribo_video_mode_valid "$requested" && ! tribo_video_blocked "$requested"; then
        printf '%s\n' "$requested"
        [ "$requested" != firmware ] || return 0
    fi
    if tribo_video_mode_valid "$previous" && [ "$previous" != "$requested" ] &&
        [ "$previous" != firmware ] && ! tribo_video_blocked "$previous"; then
        printf '%s\n' "$previous"
    fi
    printf '%s\n' firmware
}

tribo_video_reboot_once()
{
    case "$1" in firmware|'') return 1 ;; esac
    (umask 077; set -C; printf '%s\n' "$1" >"$tribo_video_state/tribo-xorg-safe-reboot") 2>/dev/null || return 1
    /sbin/shutdown -r now
}
