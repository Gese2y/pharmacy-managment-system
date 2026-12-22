# API and database reference

[Screen inventory and ERD](frontend.md) · [Schema](../backend/migrations/001_core.sql) · [Operating branch codes](../backend/migrations/002_branch_codes.sql) · [Installation and deployment](../README.md)

## Runtime

Next rewrites /api/v1/* to Go. The [server](../backend/cmd/server/main.go) opens the MySQL pool with Addis Ababa business dates (UTC+03). [HTTP routing and session checks](../backend/internal/httpapi/api.go) resolve active staff on each private request. [DTOs](../backend/internal/model/model.go) describe writes. [Services](../backend/internal/service/) validate roles, status transitions, money and stock. [Repositories](../backend/internal/repository/) own transactions, backups and projections. [Client transport](../components/api.ts) and [form adapters](../components/dashboard/commands.ts) translate existing controls without sending the entire workspace back.

All endpoints use JSON. Include the same-origin session cookie and X-Pharmacy header with value 1 on writes. Mutations return true after commit, except session establishment which returns the actor. Errors have an error string. HTTP 401 indicates missing authentication, 403 insufficient privileges, 404 unavailable records, 409 version or uniqueness conflicts and 422 invalid input. Refresh the workspace after a successful write or conflict. Never blindly retry an uncertain sale.

| Method and path | Contract |
| --- | --- |
| POST /api/v1/session | Body with numeric id and password. Returns ID, Name, Role, Area and Branch. |
| POST /api/v1/refresh, /logout | Rotate the HttpOnly refresh cookie or revoke the session family. Use an empty JSON object. |
| POST /api/v1/password | Authenticated change with current and password. |
| GET /api/v1/me | Active session ID context and test-profile status. |
| GET /api/v1/workspace | Role-scoped projection matching the dashboard's Example type. Includes actor, revision, today, branches, branchCodes, rules, daily sales aggregates, customer balances and authorized rows. |
| GET /api/v1/public/{slug} | Published content only. Missing and offline sites both return 404. |
| GET /api/v1/sites | Administrator's directory with publication, draft, previous publication and revision per slug. |
| PUT /api/v1/sites/{slug} | Administrator saves one SiteStore. Create offline at revision 1. Updates require exactly the prior revision plus one. Omitted stages are cleared. |
| GET /api/v1/backup | Administrator download of the most recent encrypted restore point. |

Operational POSTs carry actorID, revision, action, key and branch plus the fields below. actorID is a stale-session check. The signed session determines identity. The complete action allowlist is in [commands.go](../backend/internal/service/commands.go).

| POST path | Fields and accepted operations |
| --- | --- |
| /api/v1/products | products and stock arrays, index for edits. Single add, CSV import or update. Existing quantities can only change through stock operations. |
| /api/v1/staff | staff with name, role, area, active and existing id for edits. Retain an active admin. |
| /api/v1/settings | rules with earn, redeem and two tins. |
| /api/v1/suppliers | vendor with name, phone, lead and active. Suppliers with stock or open orders cannot be archived. |
| /api/v1/customers | customer with name, phone, limit, channel, due, note and optional flagged product. Create, update or log reminder. |
| /api/v1/collections | payment with customer, amount, method and reference. Reject overpayment. |
| /api/v1/prescriptions | rx includes customer, prescriber, note and product IDs. To review → Preparing → Ready → Dispensed at checkout. |
| /api/v1/sales | sale with customer or Walk-in, lines, tenders, expected total and discount, Rx link, review and prescriber information. |
| /api/v1/orders | orders with vendor, items, quantity, ETA and invoice. Draft → Sent → Confirmed → In transit. |
| /api/v1/receiving | stock for new batches, orders empty for manual entry or a single confirmed or in-transit order. Verify every line and mark Received atomically. |
| /api/v1/requests | ticket, including type, product, branch batch or receipt, proposed price, countedFrom, quantity and notes as applicable. Submit, reply, approve, reject, dispatch or receive. |
| /api/v1/alerts | read array of batch keys. A stock change invalidates acknowledgements. |
| /api/v1/drawer | amount is the opening float or counted closing cash. Server calculates variance from posted cash tenders. |
| /api/v1/backup, /api/v1/restore | Admin create, replace or restore the single SQL snapshot. No client-provided backup is executed. |

## Data dictionary

All tables use InnoDB and created_at and updated_at with microsecond precision. Money columns are DECIMAL with two places in ETB. The dashboard and Go exchange integer santim. Earning and redemption settings are expressed in ETB. Branch IDs are 0 and 1. Scope −1 means all authorized branches, never a stored transaction branch.

| Tables | Keys and relationships |
| --- | --- |
| settings, branches | Singleton operational revision, Rx sequence and rewards. Each branch has a stable ID, unique name and code and its own receipt TIN. |
| staff, suppliers | Staff ID and unique login display name. Area is validated against branch names, supplier names or All branches according to role. Supplier name is the stable vendor key. |
| products, codes, batches | Stable zero-based product IDs mirror catalog indexes. Multiple unique scan codes per product. Batch key identifies product, vendor, branch, on-hand units, expiry, shelf and minimum. An index supports earliest-expiry allocation. The minimum belongs to the product at a branch: editing a product sets it on all of that product's batches there, and new batches keep the minimum already set. The dashboard shows Low stock when the product's unexpired total at the branch is at or below that minimum (0 means no minimum). Admins, managers and store keepers can change a product's selling price; cost, VAT and prescription settings stay admin-only, and cost otherwise follows received goods. Editing a product never changes its stock, so store keepers can edit products that already have stock. |
| customers, prescriptions, rx_items | Stable customer names, contact consent, credit ceiling and optional flagged product. Prescription code identifies a branch and customer. Each product appears at most once per prescription. |
| orders, order_lines | Order code identifies supplier, branch, delivery metadata and status. Product quantities and purchase cost are captured per order line from the product cost. The supplier may revise line prices while the order is Sent; confirming locks them. Receiving the order sets each product's cost to its line price. Store keepers can change a Draft's supplier and lines before sending it. While an order is Sent, its supplier may propose a lower quantity per line (0 when unavailable); the store keeper approves (lines are reduced or removed, and an order with no lines is Cancelled) or rejects, and the supplier cannot confirm while proposals are pending. Deliveries may be partial: each receipt adds to the line's received count, the order becomes Partially received until every line is complete, and the store keeper can close the remainder. order_notes holds the store keeper and supplier messages for each sent order. When a supplier changes a line's price or proposed quantity, the API also posts an "Updated the order" message listing the changes, so the store keeper is notified. note_reads tracks how far each staff member has read per order. GET /api/v1/messages returns the caller's unread messages (store keepers: their branch; suppliers: their orders) and POST /api/v1/messages with {"order"} marks one order read without changing the shared revision. Store keepers and suppliers both see unread messages on their bell and Alerts page. Approving or rejecting a supplier's proposal also posts an "Approved the changes" or "Rejected the changes" message so the supplier is notified. Order notes in the workspace include their id and the author's staff id, so the dashboard can mark which messages are new and which are the viewer's own. A store keeper can also post a Direct receipt to /api/v1/receiving for stock bought without an order (local purchase or donation): it needs a receipt or invoice number in details and a unit cost per batch, which becomes the product's cost. |
| sales, sale_lines, tenders | Receipt number, staff, nullable customer for walk-ins, branch, totals, tax, rewards and unique refund reference. Lines capture label, price, quantity and batch balance at issue. One amount per payment method per sale. |
| collections, drawers | Collections offset customer credit by branch. Each drawer opening stores the staff ID, float and cash baseline. Closing stores the variance. |
| requests, replies | A request references the affected product and optionally a batch or sale. Replies use the parent request key. |
| movements, alert_reads, audit | Batch deltas and resulting balances. Acknowledgements keyed by staff and batch. Legacy audit data is frozen. New events are stored in security_events. |
| sites, site_versions | Slug, offline state and revision, plus one JSON document per publication stage. A stage is the unit the UI edits, imports and publishes, including bilingual content and embedded images. |
| backups | Encrypted business-data snapshot. Online restore is limited to websites, settings and unprovisioned staff additions. |
| credentials, sessions | bcrypt hashes by staff ID, refresh token digests and family state. |
| security_events, payment_refs | Append-only action history and unique payment claims. |
| customer_branches | Permitted customer and operating branch pairs. |

## Consistency and limits

One repeatable-read transaction builds each workspace. Operational mutations lock the settings revision and compare it with the submitted version. This prevents double submission and concurrent overwrites across the two designs. It also means unrelated simultaneous edits can conflict. Site writes use their own revision and coordinate with backups.

Checkout re-reads prices and costs, allocates unexpired batches by earliest expiry then code, checks restrictions and available quantities, recomputes discounts, VAT, credit and points, reconciles tender amounts, writes the receipt and records movements in one transaction. Refunds reverse original tender and item amounts and restore the issued batches. Counts verify the original quantity at approval. Transfers deduct on dispatch and create the destination batch on receipt.

The UI retains its existing table search, sorting, pagination, CSV and print logic over the authorized projection. SQL computes daily financial totals, balances and store demand. Reports and movers also group authorized receipts in the browser. The workspace currently includes all authorized receipt history. Monitor payload size and lock contention as history and concurrent staff grow. The backup feature assembles a snapshot in memory and is limited by MySQL packet size. Use external backups for disaster recovery.

## Local machine

The working development installation uses MySQL 8.4 under Homebrew on a private socket. After a restart, start this specific instance in a terminal before the Go and Next commands in the README. Its data directory has already been initialized.

```sh
D="$HOME/.local/share/gelead-mysql"
B="$(brew --prefix mysql@8.4)"
"$B/bin/mysqld" --no-defaults --basedir="$B" --datadir="$D/data" \
  --socket="$D/mysql.sock" --skip-networking --mysqlx=OFF --pid-file="$D/mysql.pid"
```

The directory is private to the current OS account. The local administrative account uses this socket without a password. This exception is for this isolated development machine only. The application uses a separate password-protected account. Do not expose this development instance to the network.
