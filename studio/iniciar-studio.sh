#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
echo "Tribo OS Studio rodando em http://127.0.0.1:18420"
exec python3 -m uvicorn studio_api:app --host 127.0.0.1 --port 18420 --reload
