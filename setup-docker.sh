#!/usr/bin/env bash
# Demo setup using the MySQL container from compose.yaml instead of a host install.
set -euo pipefail
cd "$(dirname "$0")"
umask 077
for tool in docker node npm go openssl; do command -v "$tool" >/dev/null || { echo "Missing $tool"; exit 1; }; done
[ ! -e backend/.env ] || { echo "backend/.env exists. Use the restart instructions."; exit 1; }
mkdir -p .docker/mysql-run
chmod 700 .docker
chmod 777 .docker/mysql-run 2>/dev/null || true # the container owns it after first start
[ -e .docker/mysql-root.env ] || echo "MYSQL_ROOT_PASSWORD=$(openssl rand -hex 24)" > .docker/mysql-root.env
docker compose up -d --wait mysql
admin=(docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$@"' mysql)
socket="$PWD/.docker/mysql-run/mysqld.sock"
[[ -S "$socket" && "$socket" != *"'"* ]] || { echo "MySQL socket missing at $socket"; exit 1; }
npm ci
(cd backend && go mod download)
pw="Aa9!$(openssl rand -hex 24)"
jwt=$(openssl rand -hex 32)
backup=$(openssl rand -hex 32)
"${admin[@]}" <<SQL
CREATE DATABASE gelead_demo CHARACTER SET utf8mb4;
CREATE USER 'gelead_demo_app'@'localhost' IDENTIFIED BY '$pw';
SQL
cat > backend/.env <<ENV
APP_ENV=local
APP_ORIGINS=http://127.0.0.1:3097,http://localhost:3097
MYSQL_DSN='gelead_demo_app:$pw@unix($socket)/gelead_demo'
JWT_SECRET='$jwt'
BACKUP_KEY='$backup'
LISTEN_ADDR=127.0.0.1:8097
DEV_PROFILES=0
ENV
for f in backend/migrations/*.sql; do "${admin[@]}" gelead_demo < "$f"; done
node scripts/seed.cjs | "${admin[@]}" gelead_demo
sed -e 's/APP_DB/gelead_demo/g' -e 's/APP_USER/gelead_demo_app/g' -e 's/APP_HOST/localhost/g' backend/grants.sql | "${admin[@]}"
id=$("${admin[@]}" gelead_demo -Nse "SELECT id FROM staff WHERE job='System admin' AND active=1 ORDER BY id LIMIT 1")
echo "Admin staff ID is $id."
if [ -t 0 ]; then
  echo "Set your own password now."
  cd backend
  set -a
  . ./.env
  set +a
  go run ./cmd/passwd "$id"
else
  echo "Set the admin password from a terminal: cd backend && set -a && . ./.env && set +a && go run ./cmd/passwd $id"
fi
