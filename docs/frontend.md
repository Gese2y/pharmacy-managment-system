# Frontend contract before integration

Next App Router mounts one DashboardProvider across /dashboard (Counter) and /dashboard/2 (Queue). Workspace owns role navigation, global lookup, keyboard shortcuts, period, branch and language, Work selects screens in memory and Overlay selects dialogs. The original mock role selector is now test-only. Working dashboards use /signin and server-checked sessions. See [the runtime API](backend.md) and [access control](ACCESS_CONTROL.md) for the current contract.

## Read and write map

GET /api/v1/workspace supplies a consistent role-scoped read model plus date and daily aggregates. POST /api/v1/{resource} accepts the relevant changed entities and a revision, never a replacement database. Local sorting, pagination, search, filters, printing, CSV export, barcode lookup, navigation, language and cart editing need no separate endpoints. Reuse the existing row projections over authorized data.

| UI | Existing sources and relationships | Writes under /api/v1 |
|---|---|---|
| home, charts, counter, workspace, art | day totals, counts, profit, margins, branch split, top products, queue, staff sales, stock conditions and open requests. Art and avatars are presentation | none |
| work, table, reports | sales by day, staff, product, payment and branch, profit, top movers, never sold, demand, expiry, purchases, customer statements, stock valuation. Period 7/30, scope all or branch, threshold 30/60/90/120 | alerts for read batches |
| products, details | Product and codes, pack, tax, active, cost, retail, prescription and controlled flags. Batch carries supplier, shelf, minimum, expiry and stock. CSV imports 1–250 items. Reorder uses lead time, demand and incoming orders | products, orders, receiving |
| register, counter, people | Customer and queue, prescriber, ordered items, review/preparation/ready, cart, restrictions, split cash, noncash reference, credit limit, rewards and shift float | prescriptions, sales, drawer |
| details, decisions | ticket and replies, approval or rejection, transfers dispatch then receipt, stock counts with original value, write-off, return, price, restock, supplier requests, receipt reversal | requests |
| people | Customer contact, limit, consent channel, due date, reminder, note, flagged product. Collections offset credit. Vendor contact, lead and active flag | customers, collections, suppliers |
| admin | Staff name, role, area, active, branch TINs, earning/redemption rules, activity, restore point | staff, settings, backup, restore |
| sites, website, site-preview, site-file | Gelead, Tena and Birhan. Per-slug publication, draft and previous content including two locales, media, addresses, theme, logo, metadata, service and FAQ order. Preview is an iframe message, file exchange stays local | GET /api/v1/sites, PUT /api/v1/sites/{slug} |
| landing, base, blue, atlas, journal, orbit, capsule, scene | /, /2, /3, /4 compare the Gelead themes. /pharmacy/[slug] uses the saved theme. Only published content is public. Copy and site-content provide starter text | GET /api/v1/public/{slug} |

## Data and constraints

The original data.ts generates 60 catalog items, 120 batches, 30 days of receipts, six role examples, four suppliers, six customers plus walk-in, five pending prescriptions, six orders, four tickets, rules and empty collection, drawer, log, read and movement history. Use these only for explicit database seeding. Relative expiry and sale offsets become calendar dates. Browser money is integer santim. SQL money uses fixed decimals. Preserve stable zero-based product IDs and the two operating branch indexes. Public website locations are independent of operational stores. No operational pharmacy selector exists. Preferences and unfinished input are distinct from posted records.

## Implemented ERD

```mermaid
erDiagram
 settings {
   int id PK
   bigint revision
   bigint rx_index
   decimal earn
   decimal redeem
 }
 backups {
   int id PK
   json content
 }
 branches ||--o{ orders : places
 branches ||--o{ requests : raises
 branches ||--o{ prescriptions : handles
 branches ||--o{ collections : collects
 branches ||--o{ audit : records
 branches ||--o{ drawers : operates
 staff ||--o{ sales : processes
 sales o|--o| sales : reverses
 sales o|--o{ requests : refund
 products o|--o{ customers : flagged
 products ||--o{ requests : concerns
 products ||--o{ sale_lines : sold
 batches ||--o{ alert_reads : acknowledged
 branches ||--o{ batches : stores
 products ||--o{ codes : identifies
 products ||--o{ batches : stocked
 suppliers ||--o{ batches : supplies
 suppliers ||--o{ orders : fulfills
 orders ||--|{ order_lines : contains
 products ||--o{ order_lines : ordered
 customers ||--o{ prescriptions : receives
 prescriptions ||--|{ rx_items : includes
 products ||--o{ rx_items : prescribed
 branches ||--o{ sales : books
 customers o|--o{ sales : purchases
 sales ||--|{ sale_lines : contains
 batches o|--o{ sale_lines : issued
 sales ||--|{ tenders : paid
 customers ||--o{ collections : pays
 batches ||--o{ movements : records
 batches o|--o{ requests : references
 requests ||--o{ replies : includes
 staff ||--o| credentials : authenticates
 staff ||--o{ sessions : owns
 staff o|--o{ security_events : recorded_actor
 staff ||--o{ sales : issues
 customers ||--o{ customer_branches : registered
 branches ||--o{ customer_branches : scopes
 staff ||--o{ audit : performs
 staff ||--o{ drawers : counts
 staff ||--o{ alert_reads : acknowledges
 sites ||--o{ site_versions : publishes
```

Payment_refs reserves each nonempty method and reference pair across tenders and collections. Session and security event staff links are logical. Events preserve historical identity independently of account changes. The audit table holds legacy history.

## Go design

A server entry point owns configuration and pool lifecycle. HTTP routes authenticate, validate and bind DTOs. Services authorize commands and enforce transitions. Repositories read relational projections and provide transactions. Serialize conflicting mutations using a revision row and reject stale submissions. Keep versions of editorial documents and restore points as JSON because the UI publishes or restores whole documents. Use MySQL keys and foreign keys for operational relationships.
