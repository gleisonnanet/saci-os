# dhclient can also be started by devd after the initial rc process.
if [ "$(/bin/kenv -q boot_mute 2>/dev/null)" = YES ] &&
   [ "$(/bin/kenv -q boot_verbose 2>/dev/null)" != YES ]; then
    case " ${dhclient_flags:-} " in
        *' -q '*) ;;
        *) dhclient_flags="${dhclient_flags:+$dhclient_flags }-q" ;;
    esac
    rc_startmsgs=NO

    if [ "${_boot:-}" != faststart ] || [ "${autoboot:-}" != yes ] ||
       [ "${TRIBO_RC_LOG_ACTIVE:-}" = yes ]; then
        return 0
    fi
    # Use a writable scratch filesystem, including on read-only installation media.
    if ! /sbin/mount | /usr/bin/grep -q ' on /tmp '; then
        /sbin/mount -t tmpfs -o mode=1777,size=1g tmpfs /tmp >/dev/null 2>&1 && tmpmfs=NO
    else
        tmpmfs=NO
    fi
    TRIBO_RC_LOG_ACTIVE=yes
    export TRIBO_RC_LOG_ACTIVE
    if (umask 077; : > /tmp/tribo-rc.log) 2>/dev/null; then
        clear_tmp_enable=NO
        exec >>/tmp/tribo-rc.log 2>&1
    else
        exec >/dev/null 2>&1
    fi
fi
