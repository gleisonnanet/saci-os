# Sourced by rc.conf only during native automatic startup.
# The console remains available for single-user/verbose boot and kernel errors.
if [ "${_boot:-}" = faststart ] && [ "${autoboot:-}" = yes ] &&
   [ "${TRIBO_RC_LOG_ACTIVE:-}" != yes ] &&
   [ "$(/bin/kenv -q boot_mute 2>/dev/null)" = YES ]; then
    # Use a writable scratch filesystem, including on read-only installation media.
    if ! /sbin/mount | /usr/bin/grep -q ' on /tmp '; then
        /sbin/mount -t tmpfs -o mode=1777,size=1g tmpfs /tmp 2>/dev/null && tmpmfs=NO
    else
        tmpmfs=NO
    fi
    if (umask 077; : > /tmp/tribo-rc.log) 2>/dev/null; then
        clear_tmp_enable=NO
        rc_startmsgs=NO
        TRIBO_RC_LOG_ACTIVE=yes
        export TRIBO_RC_LOG_ACTIVE
        exec >>/tmp/tribo-rc.log 2>&1
    fi
fi
