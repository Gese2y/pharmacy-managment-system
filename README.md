# Gelead Pharmacy

This project combines the existing Next.js 15 public designs and staff dashboards with a Go 1.26.12 HTTP service and a MySQL 8 InnoDB database. See [the screen inventory and ER diagram](docs/frontend.md), [database and API contract](docs/backend.md) and [image credits](IMAGERY.md).

| Route | Purpose |
| --- | --- |
| /, /2, /3, /4 | Cobalt, Atlas, Journal and Capsule views of the main published site |
| /pharmacy/[slug] | One pharmacy's published design |
| /dashboard, /dashboard/2 | Counter and Queue layouts over one operating business |
| /dashboard?edit=sites | Admin website directory |
| /dashboard?edit=website&pharmacy=gelead | Admin editor for the main publication |

An installation has **two operational branches**. The editor supports multiple independent public websites with their own locations, publishing state and branding. A new website does not provision another pharmacy's staff, inventory or financial records. Deploy a separate database, API and frontend per independent operating business.

## Security and access

Read [security architecture](docs/SECURITY.md), [assessment](docs/SECURITY_ASSESSMENT.md), [access control](docs/ACCESS_CONTROL.md), [data handling](docs/DATA_PROTECTION.md) and [test results](docs/SECURITY_TESTING.md) before deployment.

## Initial installation

Use Node 22+, npm, Go 1.26.12, MySQL 8.4 and its CLI. Run these commands from the project root. Use a migration account with DDL privileges through your local MySQL client configuration.

```sh
npm ci
mysql -e 'CREATE DATABASE gelead CHARACTER SET utf8mb4'
for migration in backend/migrations/*.sql; do
  mysql gelead < "$migration" || exit 1
done
```

Apply migrations in filename order once per database. MySQL DDL commits implicitly. Record applied versions at deployment, take a backup before upgrades and test recovery separately. The API never creates or resets tables.

Choose **one** initialization path on a fresh database.

* For development, run `node scripts/seed.cjs | mysql gelead`. This explicitly imports the former interface fixtures. It includes 6,584 receipts, 60 products, two stock locations, six staff profiles and three public site records. Some historic numbers repeated, so duplicates receive unique suffixes. Imported receipts lack original batch allocations and keep the old decision-only refund behavior.
* For real onboarding, export `ADMIN_NAME`, `BRAND`, `CITY`, `BRANCH_0`, `BRANCH_1`, `CODE_0`, `CODE_1`, `TIN_0` and `TIN_1`, then run `node scripts/bootstrap.cjs | mysql gelead`. This creates the two configured branches, one administrator with ID 1 and one offline starter site. It inserts no operational examples. Use the administrator to add staff, provision passwords by staff ID, then use a store keeper to add suppliers before entering products. Check both languages, contact details and all starter copy before publishing.

Create a dedicated API account using a generated password. Adjust the account host to the API network. For a local socket installation the grants are

```sql
CREATE USER 'pharmacy'@'localhost' IDENTIFIED BY 'REPLACE_WITH_GENERATED_PASSWORD';
-- Apply backend/grants.sql after substituting APP_DB, APP_USER and APP_HOST.
```

## Configuration and startup

Copy [backend/.env.example](backend/.env.example) to `backend/.env` and protect it with `chmod 600 backend/.env`. The service reads process environment variables. Use a private secret store for deployment.

| Variable | Meaning |
| --- | --- |
| MYSQL_DSN | go-sql-driver/mysql connection string. A local socket example is `pharmacy:password@unix(/path/mysql.sock)/gelead`. Use authenticated TLS for remote databases. |
| JWT_SECRET | Independent random signing key for each installation. Generate with `openssl rand -hex 32` |
| BACKUP_KEY | Separate 32-byte encryption key encoded as 64 hexadecimal characters. Use another independent openssl rand -hex 32 value and escrow it securely. |
| APP_ENV | production by default. Use local only for a private loopback HTTP preview. |
| APP_ORIGINS | Exact comma-separated browser origins including scheme and port. For local preview use http://127.0.0.1:3097,http://localhost:3097 |
| DEV_PROFILES | 0 for all working installations. 1 enables synthetic personas only on the local disposable gelead_test schema. |
| LISTEN_ADDR | Go defaults to 127.0.0.1:8097 |
| PHARMACY_API | Next server only. Defaults to http://127.0.0.1:8097. Set at both build and runtime if changed. |

Set the first staff password from a trusted terminal with the backend environment loaded. Use the admin ID from the actual database. New staff have no password until provisioned.

```sh
cd backend
set -a
. ./.env
set +a
go run ./cmd/passwd STAFF_ID
```

Start Go in one terminal and Next in a second.

```sh
cd backend
set -a
. ./.env
set +a
go run ./cmd/server
```

```sh
npm run build
npm start -- --hostname 127.0.0.1 --port 3097
```

Open [the dashboard](http://127.0.0.1:3097/dashboard) in local development. Use `npm run dev -- --hostname 127.0.0.1 --port 3097` for live frontend editing. Do not run dev and production builds in the same directory simultaneously.

### Deployment

1. Build Go using `cd backend && go build -o server ./cmd/server`. Run the binary and Next under a service supervisor. Configure the Go address and Next's internal API target on a private network.
2. Disable DEV_PROFILES. Terminate HTTPS at the edge, proxy the Next origin including /api, preserve Origin, Cookie and Set-Cookie, disable caching for authenticated routes, restrict direct API access and rate-limit authentication. Allow up to 28 MiB per CMS request and configure database packet capacity for the largest site or backup.
3. Use /signin with a staff ID and password. Staff can change passwords from the profile menu. The operator reset command revokes previous sessions. See docs/SECURITY.md.
4. Test permissions and recovery in staging. Save separate encrypted infrastructure backups. The in-app encrypted snapshot supports limited configuration restore. It cannot undo posted sales, stock or permission changes.
5. Old browser-only edits are not automatically imported. Existing site JSON files can be imported through the admin directory. Browser preferences stay local. Business writes require connectivity.

## Checks

Run `npm run typecheck`, `cd backend && go vet ./... && go test ./...`. Integration tests require a seeded **disposable** database named gelead_test. Use a standalone test stack and never run these against a live installation. Prepare it with the following commands from the root.

```sh
mysql -e 'CREATE DATABASE gelead_test CHARACTER SET utf8mb4'
for migration in backend/migrations/*.sql; do
  mysql gelead_test < "$migration" || exit 1
done
node scripts/seed.cjs | mysql gelead_test
export TEST_SNAPSHOT="$(mktemp)"
mysqldump --no-tablespaces --set-gtid-purged=OFF gelead_test > "$TEST_SNAPSHOT"
echo 'ANALYZE TABLE sales,sale_lines,tenders;' >> "$TEST_SNAPSHOT"
```

Use the table-specific grants in backend/grants.sql for a separate test API account on gelead_test. Set TEST_MYSQL_DSN to the connection string ending in /gelead_test. Run `(cd backend && go test -count=1 ./...)`. For browser tests start a separate Go instance with MYSQL_DSN set to TEST_MYSQL_DSN and DEV_PROFILES=1. Point the test frontend at that server. Tests reset gelead_test from TEST_SNAPSHOT before each linked workflow. Set MYSQL_USER for the CLI restore account (defaults to root), configure CLI credentials privately and run `CHROME_CHANNEL=chrome BASE_URL=http://127.0.0.1:3097 npm test`. Playwright uses one worker. Remove the temporary dump when finished.

## Scope

Payment methods record receipts and references. Reminder buttons log contact. The original forms have no payment processor or outbound messaging integration. The development fixtures, clinical prompts and receipt formats have not been validated for clinical use, regulatory compliance or fiscal certification.

The original visual references included Halvane, Anamorph and Stillform from the local New Sites collection. The app runs independently of those folders.
