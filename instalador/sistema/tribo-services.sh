#!/bin/sh
# Apply to the mounted target or to the running FreeBSD installation.
set -eu
root=${1:?target directory}
test -f "$root/usr/local/lib/nss_mdns_minimal.so.1"
nss="$root/etc/nsswitch.conf"
if ! grep -Eq '^hosts:.*[[:space:]]mdns' "$nss"; then
    sed -i '' -E '/^hosts:/s/[[:space:]]+dns([[:space:]]|$)/ mdns_minimal dns\1/' "$nss"
fi
grep -Eq '^hosts:.*[[:space:]]mdns' "$nss"
pulse="$root/usr/local/etc/pulse"
if [ -f "$pulse/default.pa" ]; then
    mkdir -p "$pulse/default.pa.d"
    sed -i '' -E '/^[[:space:]]*load-module[[:space:]]+module-console-kit([[:space:]]|$)/s/^/# Tribo: /' "$pulse/default.pa"
fi
