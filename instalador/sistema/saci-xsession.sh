#!/bin/sh
# Firefox is the only X client; no desktop or window manager is started.
mkdir -p /tmp/saci-kiosk-home/.cache /tmp/saci-kiosk-home/firefox-profile
cat > /tmp/saci-kiosk-home/firefox-profile/user.js <<'EOF'
user_pref("browser.startup.homepage", "http://127.0.0.1:8000/desktop/");
user_pref("browser.startup.page", 0);
user_pref("browser.startup.homepage_override.mstone", "ignore");
user_pref("startup.homepage_welcome_url", "");
user_pref("startup.homepage_welcome_url.additional", "");
user_pref("browser.aboutwelcome.enabled", false);
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.sessionstore.resume_from_crash", false);
user_pref("browser.fullscreen.autohide", true);
EOF
profile=/tmp/saci-kiosk-home/firefox-profile
    mkdir -p "$profile/chrome"
    cat >> "$profile/user.js" <<'PREFS'
user_pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);
user_pref("datareporting.policy.dataSubmissionPolicyBypassNotification", true);
user_pref("browser.startup.firstrunSkipsHomepage", true);
PREFS
    cat > "$profile/chrome/userChrome.css" <<'CSS'
#navigator-toolbox, #sidebar-main, #sidebar-box, #sidebar-splitter, #TabsToolbar, #browser-bottombox { display: none !important; }
CSS
chown -R kiosk:kiosk /tmp/saci-kiosk-home
export HOME=/tmp/saci-kiosk-home
export XDG_CACHE_HOME=/tmp/saci-kiosk-home/.cache
export FONTCONFIG_FILE=/usr/local/etc/fonts/fonts.conf
export FONTCONFIG_PATH=/usr/local/etc/fonts
if [ -n "${XAUTHORITY:-}" ] && [ -f "$XAUTHORITY" ]; then
    chown kiosk:kiosk "$(dirname "$XAUTHORITY")" "$XAUTHORITY"
fi
{
    echo "DISPLAY=${DISPLAY:-unset}"
    echo "XAUTHORITY=${XAUTHORITY:-unset}"
    if [ -n "${XAUTHORITY:-}" ]; then ls -l "$XAUTHORITY"; fi
} >/tmp/saci-xsession-env.log 2>&1

set -- /usr/bin/env \
    HOME=/tmp/saci-kiosk-home \
    XDG_CACHE_HOME=/tmp/saci-kiosk-home/.cache \
    FONTCONFIG_FILE=/usr/local/etc/fonts/fonts.conf \
    FONTCONFIG_PATH=/usr/local/etc/fonts
[ -n "${DISPLAY:-}" ] && set -- "$@" "DISPLAY=$DISPLAY"
[ -n "${XAUTHORITY:-}" ] && set -- "$@" "XAUTHORITY=$XAUTHORITY"
set -- "$@" /usr/local/lib/firefox/firefox --no-remote \
    --profile /tmp/saci-kiosk-home/firefox-profile
url=http://127.0.0.1:8000/
if [ -f /etc/saci-desktop ]; then url=${url}desktop/; fi
size=$(/usr/local/bin/python3.12 /usr/local/share/saci-installer/paje_screen.py 2>>/tmp/saci-firefox.log)
    if [ -n "$size" ]; then
        width=${size%% *}
        height=${size#* }
        set -- "$@" --width "$width" --height "${height% }"
    fi
set -- "$@" --kiosk "$url"
exec /usr/sbin/chroot -u kiosk -g kiosk / "$@" > /tmp/saci-firefox.log 2>&1
