#!/usr/bin/env bash
# Starts MySQL and the Go API in Docker (they keep running in the background),
# then runs the Next dev server on port 3000 unless something already uses it.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -e backend/.env ] || { echo "backend/.env missing. Run setup-docker.sh first."; exit 1; }
docker compose up -d --build --wait
echo "MySQL and the API are running. Stop them with: docker compose stop"
if ss -ltn 2>/dev/null | grep -q ':3000\b'; then
  echo "Port 3000 is already in use; assuming your Next dev server is running there."
  echo "Open http://localhost:3000"
else
  exec npm run dev -- --port 3000
fi
