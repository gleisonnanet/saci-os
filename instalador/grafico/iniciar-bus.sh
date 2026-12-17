#!/bin/sh
# Xpra recebe o endereço e o PID para encerrar o barramento desta instância.
set -eu
bus=$(/usr/local/bin/dbus-daemon --session --fork --address="unix:path=${XDG_RUNTIME_DIR:?}/bus" --print-address=1 --print-pid=1)
printf '%s\n' "$bus" | awk 'NR==1 {print "DBUS_SESSION_BUS_ADDRESS=" $0} NR==2 {print "DBUS_SESSION_BUS_PID=" $0}'
