#!/usr/bin/env bash
# Runs Go and Playwright checks against the disposable gelead_test schema in the
# compose MySQL container. Never touches gelead_demo or any working database.
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
umask 077
export PATH="$root/scripts/bin:$PATH"
docker compose up -d --wait mysql
socket="$root/.docker/mysql-run/mysqld.sock"
# Rebuild the disposable schema when a migration, seed or grant changed since the snapshot.
if [ -e .docker/test-snapshot.sql ] && [ -n "$(find backend/migrations backend/grants.sql scripts/seed.cjs -newer .docker/test-snapshot.sql)" ]; then
  echo "== Schema changed; rebuilding gelead_test"
  rm -f .docker/test.env
fi
if [ ! -e .docker/test.env ]; then
  pw="Aa9!$(openssl rand -hex 24)"
  mysql <<SQL
DROP DATABASE IF EXISTS gelead_test;
DROP USER IF EXISTS 'gelead_test_app'@'localhost';
CREATE DATABASE gelead_test CHARACTER SET utf8mb4;
CREATE USER 'gelead_test_app'@'localhost' IDENTIFIED BY '$pw';
SQL
  for f in backend/migrations/*.sql; do mysql gelead_test < "$f"; done
  node scripts/seed.cjs | mysql gelead_test
  sed -e 's/APP_DB/gelead_test/g' -e 's/APP_USER/gelead_test_app/g' -e 's/APP_HOST/localhost/g' backend/grants.sql | mysql
  echo "TEST_MYSQL_DSN='gelead_test_app:$pw@unix($socket)/gelead_test'" > .docker/test.env
  docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot --no-tablespaces --set-gtid-purged=OFF gelead_test' > .docker/test-snapshot.sql
  echo 'ANALYZE TABLE sales,sale_lines,tenders;' >> .docker/test-snapshot.sql
fi
set -a
. .docker/test.env
set +a
export TEST_SNAPSHOT="$root/.docker/test-snapshot.sql"
mysql gelead_test < "$TEST_SNAPSHOT" >/dev/null

echo "== Go checks"
(cd backend && go vet ./... && go test -count=1 ./...)

echo "== Browser tests"
logs="$root/.docker/test-logs"
mkdir -p "$logs"
pids=()
# Each server runs in its own session so its child processes (next-server) stop with it.
# The test server rewrites next-env.d.ts to point at .next-test; put it back afterwards.
cp next-env.d.ts "$logs/next-env.d.ts"
trap 'for p in "${pids[@]}"; do kill -- "-$p" 2>/dev/null || true; done; cp "$logs/next-env.d.ts" next-env.d.ts' EXIT
(cd backend && go build -o "$logs/server" ./cmd/server)
MYSQL_DSN="$TEST_MYSQL_DSN" JWT_SECRET="$(openssl rand -hex 32)" BACKUP_KEY="$(openssl rand -hex 32)" \
  APP_ENV=local DEV_PROFILES=1 LISTEN_ADDR=127.0.0.1:8098 \
  APP_ORIGINS=http://127.0.0.1:3098,http://localhost:3098 \
  setsid "$logs/server" > "$logs/api.log" 2>&1 &
pids+=($!)
NEXT_DIST_DIR=.next-test PHARMACY_API=http://127.0.0.1:8098 setsid npx next dev --hostname 127.0.0.1 --port 3098 > "$logs/next.log" 2>&1 &
pids+=($!)
for _ in $(seq 120); do curl -sf -o /dev/null http://127.0.0.1:3098/ && break; sleep 1; done
# Compile the heavy dev routes up front so first tests don't hit assertion timeouts.
# Sign in a test persona first so /dashboard compiles instead of redirecting.
jar="$logs/cookies"
curl -s -o /dev/null -c "$jar" -H 'Origin: http://127.0.0.1:3098' -H 'X-Pharmacy: 1' -H 'Content-Type: application/json' \
  -d '{"role":"Pharmacist"}' http://127.0.0.1:3098/api/v1/session || true
for page in /2 /3 /4 /signin /dashboard /dashboard/2 /pharmacy/gelead; do curl -s -o /dev/null -b "$jar" --max-time 120 "http://127.0.0.1:3098$page" || true; done
BASE_URL=http://127.0.0.1:3098 CHROME_CHANNEL="${CHROME_CHANNEL:-chrome}" npx playwright test "$@"
