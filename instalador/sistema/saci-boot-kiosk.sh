#!/bin/sh
# Mount writable scratch space, start the API, then launch Firefox directly on Xorg.
if ! touch /tmp/.saci-writable-check 2>/dev/null; then
    /sbin/mount -t tmpfs -o mode=1777,size=1g tmpfs /tmp || exit 1
fi
rm -f /tmp/.saci-writable-check
# A tmpfs mount hides any directory created earlier by rc.local.
mkdir -p /tmp/bsdinstall_etc
# Por padrão a API só escuta no próprio convidado. Para acompanhar pelo host,
# defina saci_kiosk_api_host="0.0.0.0" no rc.conf da mídia e encaminhe a porta somente
# para o loopback do host (hostfwd=tcp:127.0.0.1:PORTA-:8000).
SACI_API_HOST=${SACI_API_HOST:-127.0.0.1}
/usr/local/bin/uvicorn main:app --app-dir /usr/local/share/saci-installer --host "$SACI_API_HOST" --port 8000 >>/tmp/saci-installer.log 2>&1 &
echo $! >/tmp/saci-installer-api.pid
tries=0
while [ "$tries" -lt 30 ]; do
    if /usr/bin/fetch -qo /dev/null http://127.0.0.1:8000/api/status; then
        break
    fi
    sleep 1
    tries=$((tries + 1))
done
ulimit -c 0
mkdir -p /tmp/saci-xinit-home
chmod 700 /tmp/saci-xinit-home
touch /tmp/saci-xinit-home/.Xauthority
chmod 600 /tmp/saci-xinit-home/.Xauthority
export HOME=/tmp/saci-xinit-home
export XAUTHORITY=/tmp/saci-xinit-home/.Xauthority
exec /usr/local/bin/xinit /usr/local/share/saci-installer/saci-xsession.sh -- /usr/local/bin/Xorg :0 vt1 -keeptty -nolisten tcp -s 0 -dpms -logfile /tmp/saci-xorg.log >>/tmp/saci-xinit.log 2>&1
