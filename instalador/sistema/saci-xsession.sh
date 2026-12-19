#!/bin/sh
# Firefox is the only X client; no desktop or window manager is started.
# Installed accounts are selected and validated by the greeter below.
if [ -n "${TRIBO_X_ATTEMPT:-}" ]; then
    touch "$TRIBO_X_ATTEMPT/started"
    if [ -f /etc/saci-desktop ] && [ ! -f "$TRIBO_BOOT_DIR/av-test" ]; then
        (
            . /usr/local/share/saci-installer/tribo-xorg-recovery.sh
            # xinit starts this client only after X accepts connections.
            # Record a mode after an output remains usable past early startup.
            sleep 5
            for retry in 1 2 3 4 5; do
                [ -f "$TRIBO_X_ATTEMPT/active" ] || exit 0
                if /usr/bin/timeout 3 /usr/local/bin/xrandr --current 2>/dev/null |
                    awk '$2 == "connected" && $0 ~ /[0-9]+x[0-9]+[+-][0-9]+[+-][0-9]+/ {active=1} END {exit !active}'; then
                    if [ -f "$TRIBO_X_ATTEMPT/active" ]; then
                        tribo_video_remember "$TRIBO_VIDEO_MODE"
                    fi
                    exit 0
                fi
                sleep 1
            done
        ) &
    fi
fi
if [ ! -f /etc/saci-desktop ]; then
    session_user=kiosk
    session_group=$(id -gn "$session_user") || exit 1
fi
[ ! -f /etc/saci-lang ] || export LANG="$(cat /etc/saci-lang)"
/usr/local/bin/python3.12 /usr/local/share/saci-installer/paje_screen.py >>/tmp/saci-firefox.log 2>&1
# Package installation from an image may skip the GLib post-install trigger.
schemas=/usr/local/share/glib-2.0/schemas
if [ -x /usr/local/bin/glib-compile-schemas ] && [ -d "$schemas" ] && [ -w "$schemas" ] && [ ! -s "$schemas/gschemas.compiled" ]; then
    /usr/local/bin/glib-compile-schemas "$schemas" >>/tmp/saci-firefox.log 2>&1
fi
# Firefox policies affect the installed browser. Preserve any local administrator policy.
distribution=/usr/local/lib/firefox/distribution
if [ -f /etc/saci-desktop ] && [ ! -e "$distribution/policies.json" ]; then
    mkdir -p "$distribution"
    ( set -C; printf '%s\n' '{"policies":{"DisableFirefoxStudies":true,"DisableRemoteImprovements":true,"UserMessaging":{"FirefoxLabs":false}}}' > "$distribution/policies.json" )
fi
# The graphical handoff starts as soon as X is available, while the local API
# is starting. It is advisory and cannot block the normal desktop.
if [ -n "${TRIBO_BOOT_DIR:-}" ] && [ -f /usr/local/share/saci-installer/tribo-splash.py ]; then
    /usr/local/bin/python3.12 /usr/local/share/saci-installer/tribo-splash.py >>/tmp/tribo-splash.log 2>&1 &
fi
tries=0
while [ "$tries" -lt 30 ]; do
    if /usr/bin/fetch -qo /dev/null http://127.0.0.1:8000/api/status; then
        [ -z "${TRIBO_BOOT_DIR:-}" ] || touch "$TRIBO_BOOT_DIR/api"
        break
    fi
    sleep 1
    tries=$((tries + 1))
done
session_home=/tmp/saci-kiosk-home
workspace=
if [ -f /etc/saci-desktop ]; then
    /usr/local/bin/python3.12 /usr/local/share/saci-installer/grafico/greeter.py || exit 1
    session_user=$(cat /etc/saci-session-user)
    session_group=$(id -gn "$session_user") || exit 1
    session_home=$(getent passwd "$session_user" | cut -d: -f6)
    [ -d "$session_home" ] || exit 1
    workspace="$(dirname "$session_home")/Workspace"
fi
# Do not inherit the launcher's supplementary groups. Grant only
# expected groups when the selected account is actually a member.
media_groups="$session_group"
session_groups="$session_group"
for extra in wheel video operator; do
    case " $(id -Gn "$session_user") " in
        *" $extra "*)
            session_groups="$session_groups,$extra"
            [ "$extra" != video ] || media_groups="$media_groups,video"
            ;;
    esac
done
# Uma sessão de visita inicia só o navegador, sem token nem ponte do Pajé.
if [ -f /etc/saci-desktop ] && { [ "$session_user" = visitante ] || [ "$(getent passwd "$session_user" | cut -d: -f7)" = /usr/sbin/nologin ]; }; then
    if [ -n "${XAUTHORITY:-}" ] && [ -f "$XAUTHORITY" ]; then
        chown "$session_user:$session_group" "$(dirname "$XAUTHORITY")" "$XAUTHORITY"
    fi
    rm -f /var/run/tribo-session-grant /var/run/tribo-session-generation
    exec /usr/sbin/chroot -u "$session_user" -g "$session_group" -G "$media_groups" / /usr/bin/env HOME="$session_home" \
        /usr/local/lib/firefox/firefox --no-remote --private-window about:blank
fi
profile="$session_home/.local/share/paje/kiosk/firefox"
if [ ! -f /etc/saci-desktop ]; then
    install -d -m 700 -o "$session_user" -g "$session_group" "$session_home"
fi
# Create the profile with the user's permissions, including when a preserved
# configuration contains symbolic links.
 /usr/sbin/chroot -u "$session_user" -g "$session_group" -G "$media_groups" / /bin/sh -s "$session_home" "$profile" "$workspace" <<'USER_PROFILE'
set -eu
session_home=$1
profile=$2
workspace=$3
mkdir -p "$profile" "$session_home/.cache"
cat > "$profile/user.js" <<'EOF'
user_pref("browser.startup.homepage", "http://127.0.0.1:8000/desktop/");
user_pref("browser.startup.page", 0);
user_pref("sidebar.revamp", false);
user_pref("media.videocontrols.picture-in-picture.video-toggle.enabled", false);
user_pref("sidebar.verticalTabs", false);
user_pref("sidebar.visibility", "hide-sidebar");
user_pref("app.shield.optoutstudies.enabled", false);
user_pref("nimbus.rollouts.enabled", false);
user_pref("browser.cache.check_doc_frequency", 1);
user_pref("browser.tabs.splitView.enabled", true);
user_pref("browser.startup.homepage_override.mstone", "ignore");
user_pref("startup.homepage_welcome_url", "");
user_pref("startup.homepage_welcome_url.additional", "");
user_pref("browser.aboutwelcome.enabled", false);
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.sessionstore.resume_from_crash", false);
user_pref("browser.fullscreen.autohide", true);
user_pref("dom.disable_open_during_load", true);
user_pref("browser.link.open_newwindow.restriction", 0);
EOF
if [ -n "$workspace" ] && [ -d "$workspace/Downloads" ]; then
    printf 'user_pref("browser.download.dir", "%s/Downloads");\nuser_pref("browser.download.folderList", 2);\nuser_pref("browser.download.useDownloadDir", true);\n' "$workspace" >> "$profile/user.js"
fi
    mkdir -p "$profile/chrome"
    cat >> "$profile/user.js" <<'PREFS'
user_pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);
user_pref("datareporting.policy.dataSubmissionPolicyBypassNotification", true);
user_pref("browser.startup.firstrunSkipsHomepage", true);
PREFS
    cat > "$profile/chrome/userChrome.css" <<'CSS'
#navigator-toolbox, #sidebar-main, #sidebar-box, #sidebar-splitter, #TabsToolbar, #browser-bottombox { display: none !important; }
/* The kiosk has no browser toolbar above the content. */
#tabbrowser-tabpanels > :not(.split-view-panel) .browserContainer {
  border-block-start: none !important;
  --content-area-start-radius: 0px !important;
}
/* O divisor nativo continua disponível para ajustes manuais. */
#tabbrowser-tabpanels[splitview]:not(:has(.split-view-panel[width])) .split-view-panel[column="1"] {
  flex: 0 0 min(42vw, clamp(260px, 17.5vw, 370px)) !important;
  min-width: 0 !important;
}
CSS
HOME="$session_home" XDG_CONFIG_HOME="$session_home/.config" /usr/local/bin/python3.12 -I /usr/local/share/saci-installer/tribo_fonts.py init >> "$profile/user.js" || echo "Tribo: Fontconfig indisponível" >&2
if [ ! -f "$session_home/.icons/default/index.theme" ] && [ -f /usr/local/share/saci-installer/tribo_cursor_theme.py ]; then
    HOME="$session_home" /usr/local/bin/python3.12 -I /usr/local/share/saci-installer/tribo_cursor_theme.py graphite 32 || :
fi
if [ -f "$session_home/.Xresources" ] && [ -x /usr/local/bin/xrdb ]; then
    DISPLAY="${DISPLAY:-:0}" XAUTHORITY="${XAUTHORITY:-}" /usr/local/bin/xrdb -merge "$session_home/.Xresources" 2>/dev/null || :
fi
chmod 700 "$profile"
USER_PROFILE
[ "$?" -eq 0 ] || exit 1
export HOME="$session_home"
export XDG_CACHE_HOME="$session_home/.cache"
export FONTCONFIG_FILE=/usr/local/etc/fonts/fonts.conf
export FONTCONFIG_PATH=/usr/local/etc/fonts
if [ -n "${XAUTHORITY:-}" ] && [ -f "$XAUTHORITY" ]; then
    chown "$session_user:$session_group" "$(dirname "$XAUTHORITY")" "$XAUTHORITY"
fi
{
    echo "DISPLAY=${DISPLAY:-unset}"
    echo "XAUTHORITY=${XAUTHORITY:-unset}"
    if [ -n "${XAUTHORITY:-}" ]; then ls -l "$XAUTHORITY"; fi
} >/tmp/saci-xsession-env.log 2>&1

set -- /usr/bin/env \
    PATH=/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin \
    HOME="$session_home" \
    XDG_CACHE_HOME="$session_home/.cache" \
    XDG_CONFIG_HOME="$session_home/.config" \
    XDG_DATA_HOME="$session_home/.local/share" \
    XDG_STATE_HOME="$session_home/.local/state" \
    WORKSPACE="$workspace" \
    XCURSOR_THEME=Tribo-graphite \
    XCURSOR_SIZE=32 \
    FONTCONFIG_FILE=/usr/local/etc/fonts/fonts.conf \
    FONTCONFIG_PATH=/usr/local/etc/fonts
[ -n "${DISPLAY:-}" ] && set -- "$@" "DISPLAY=$DISPLAY"
[ -n "${XAUTHORITY:-}" ] && set -- "$@" "XAUTHORITY=$XAUTHORITY"
if [ -f /etc/saci-desktop ]; then
    (umask 077; printf '%s\n' "$XAUTHORITY" > /var/run/tribo-display-auth)
    /bin/timeout 8 /usr/local/bin/python3.12 /usr/local/share/saci-installer/tribo_controls.py >>/tmp/saci-firefox.log 2>&1 || :
    set -- "$@" "TRIBO_SESSION_GRANT=$(cat /var/run/tribo-session-grant)" /usr/local/bin/python3.12 /usr/local/share/saci-installer/grafico/sessao.py
fi
set -- "$@" /usr/local/lib/firefox/firefox --no-remote \
    --profile "$profile"
url=http://127.0.0.1:8000/
if [ -f /etc/saci-desktop ]; then
    url=${url}desktop/
    if [ -f /var/db/saci-qwen-teste ] && /usr/sbin/pciconf -l | grep -qi 'device=0x2504'; then
        url='http://127.0.0.1:8000/desktop/?app=terminal'
    fi
fi

if [ ! -f /etc/saci-desktop ] && [ -f /usr/local/share/saci-installer/grafico/sessao.py ]; then
    (
        while :; do
            sleep 1.5
            DISPLAY="${DISPLAY:-:0}" XAUTHORITY="${XAUTHORITY:-}" /usr/local/bin/python3.12 -c "import sys; sys.path.insert(0,'/usr/local/share/saci-installer/grafico'); import sessao; sessao._fit_kiosk_to_root()" 2>/dev/null || :
        done
    ) &
fi
if [ -x /usr/local/bin/tribo-guard ]; then
    /usr/sbin/chroot -u "$session_user" -g "$session_group" -G "$session_groups" / \
        /usr/bin/env PATH=/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin \
        DISPLAY="${DISPLAY:-:0}" XAUTHORITY="${XAUTHORITY:-}" HOME="$session_home" \
        /usr/local/bin/tribo-guard --daemon >/tmp/tribo-guard.log 2>&1 &
fi
set -- "$@" --kiosk "$url"
[ -z "${TRIBO_BOOT_DIR:-}" ] || touch "$TRIBO_BOOT_DIR/browser"
exec /usr/sbin/chroot -u "$session_user" -g "$session_group" -G "$session_groups" / "$@" > /tmp/saci-firefox.log 2>&1
