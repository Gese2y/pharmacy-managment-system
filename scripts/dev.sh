#!/usr/bin/env bash
# Starts MySQL, the Go API and (if port 3000 is free) the Next dev server for local use.
# Press Ctrl+C to stop the API and Next. MySQL keeps running; stop it with docker compose stop.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -e backend/.env ] || { echo "backend/.env missing. Run setup-docker.sh first."; exit 1; }
docker compose up -d --wait mysql
pids=()
trap 'for p in "${pids[@]}"; do kill -- "-$p" 2>/dev/null || true; done' EXIT
trap 'exit 130' INT TERM
(cd backend && set -a && . ./.env && set +a && exec setsid go run ./cmd/server) &
pids+=($!)
if ss -ltn 2>/dev/null | grep -q ':3000\b'; then
  echo "Port 3000 is already in use; assuming your Next dev server is running there."
else
  setsid npm run dev -- --port 3000 &
  pids+=($!)
fi
echo "Open http://localhost:3000 once the API reports it is listening on 127.0.0.1:8097."
wait -n
