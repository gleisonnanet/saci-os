#!/bin/sh
# Abre a pasta web/ no navegador do próprio computador, sem VM.
# O instalador e os apps visuais funcionam; as rotas /api/ não existem aqui.
set -eu
cd "$(dirname "$0")/../web"
echo "Abra http://127.0.0.1:8080/desktop/ ou http://127.0.0.1:8080/app/saci/"
exec python3 -m http.server 8080 --bind 127.0.0.1
