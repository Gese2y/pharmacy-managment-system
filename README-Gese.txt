GELEAD PHARMACY | LOCAL SETUP FOR GESE

Unzip Gelead-Pharmacy.zip and open a terminal inside Gelead-Pharmacy.
Run your own local copy. The sender's localhost is offline.
The archive includes Next.js, Go, MySQL migrations, sample data, artwork,
tests and documentation. No shared passwords or live database are included.

1. Install the tools

Use macOS or Linux (on Windows use Ubuntu in WSL2 with all tools and
MySQL inside WSL). Install Node.js 22 or newer with npm, Go 1.26.12,
MySQL 8.4 Server and its mysql client, Bash and OpenSSL.
Start MySQL. On macOS with Homebrew MySQL 8.4 you can run

  brew services start mysql@8.4
  export PATH="$(brew --prefix mysql@8.4)/bin:$PATH"

Check node -v, npm -v, go version, mysql --version and openssl version.
Internet access is required for the first install.

2. Set up the demo once

Use a fresh local MySQL installation with socket access. Use a MySQL
administrator with database, user and grant privileges for setup only.
For a password-protected local MySQL root account run

  bash setup-demo.sh -u root -p

Enter your own MySQL password at each MySQL prompt. If your MySQL client
already has administrator credentials configured, run bash setup-demo.sh
without flags. Never put a password on the command line.

This creates a new gelead_demo database and gelead_demo_app local user,
generates private keys in backend/.env, installs dependencies, applies
all migrations and loads synthetic demo records. It stops if the database
or account already exists. Keep backend/.env private. Never share it.

At the final Go password prompt set a NEW administrator password twice
(14 to 72 ASCII characters recommended). Use the printed staff ID for login.
The seeded System admin is ID 5. There is no default password.

3. Start both services each time

Terminal A, from the extracted project folder

  cd backend
  set -a
  . ./.env
  set +a
  go run ./cmd/server

Terminal B, from the extracted project folder

  npm run dev -- --hostname 127.0.0.1 --port 3097

Keep both running. Open http://127.0.0.1:3097 in your browser.
Sign in at http://127.0.0.1:3097/signin with the admin staff ID and
the password you just set. Try /dashboard and /dashboard/2.
Website management is at /dashboard?edit=sites after sign-in.
Public designs are at /, /2, /3 and /4. Stop both servers with Ctrl+C.

4. Troubleshooting

If password setup failed after seeding, use Terminal A's commands up to
and including set +a, then run go run ./cmd/passwd 5 instead of the server.
Use the same command with another staff ID to provision that user's password.
If the API is unavailable, check that MySQL and Terminal A are running
and that ports 8097 and 3097 are free. Do not rerun setup on an existing DB.
If setup stops partway, inspect the failed step and use README.md to
complete only missing steps. Never drop a database with data you need.

For clean business onboarding, deployment, test setup and security limits
read README.md and docs/SECURITY.md. This demo is for local evaluation
only. Keep it private and use synthetic data.

5. MySQL in Docker (alternative to a host MySQL install)

Instead of step 2 you can run bash setup-docker.sh. It starts MySQL 8.4
from compose.yaml with networking disabled. The API connects through the
socket shared at .docker/mysql-run/mysqld.sock. The generated root password
is in .docker/mysql-root.env and data lives in the mysql-data volume. Both
.docker/ and backend/.env are git-ignored. Before starting the services
each time, run docker compose up -d --wait. Stop MySQL with
docker compose stop. docker compose down -v deletes all data.

6. Tests with Docker MySQL

Run scripts/test-docker.sh from the project folder. The first run creates
the disposable gelead_test database with its own restricted account, then
saves a snapshot in .docker/test-snapshot.sql. Each run restores that
snapshot, runs go vet and go test against gelead_test, starts a separate
API on 127.0.0.1:8098 and Next on 127.0.0.1:3098 and runs Playwright in
Chrome. Pass a spec file to run only that file. Logs are written to
.docker/test-logs. Stop any other next dev server in this folder first.
scripts/bin/mysql forwards mysql commands into the container.

7. One-command start

Run scripts/dev.sh from the project folder. MySQL and the Go API run in
Docker (compose.yaml) with restart: unless-stopped, so they keep running in
the background and come back after a reboot. The script also starts Next on
port 3000 unless something already uses that port. "Service unavailable.
Please retry." in the browser means the API is not running: check it with
docker compose ps and docker compose logs api. After editing backend/.env,
run docker compose up -d so the API picks up the change. Stop everything
with docker compose stop. Run password and test commands as before.
