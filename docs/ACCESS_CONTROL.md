# Access control

Go resolves the active staff row for every protected operation. The browser's actorID must match the authenticated subject. IDs, dropdown choices and hidden navigation cannot grant authority. A branch-scoped staff record without a recognized assignment is refused. The two operating branches are distinct from CMS contact locations. Separate installations are required for independent pharmacy businesses.

| Role | Read scope and permitted changes |
| --- | --- |
| Pharmacist | Assigned branch inventory, linked customers, prescriptions, sales, alerts and requests. May prepare and dispense, record sales, request a reversal, create or update customers, record consent reminders and collect credit. |
| Cashier | Assigned branch checkout information, own receipts and drawer. OTC sales only. No prescription queue, staff, audit, backup, product changes or stock adjustments. Customer contact and note fields are removed. |
| Store keeper | Assigned stock, suppliers, demand, product maintenance, purchase drafts, dispatch to supplier, receipt, counts and requests. May enter new products. Cannot directly change existing prices, cost, VAT or prescription flags. May dispatch and receive approved transfers from the assigned origin. |
| Manager | Both branches for operational reporting, customer creation and request decisions. Can approve or reject adjustments, reversals, restocks, transfers and proposed prices. No staff, session administration or CMS rights. |
| Supplier | Orders addressed to the assigned active supplier excluding drafts, and its supplier requests only. May confirm orders, supply delivery metadata, mark in transit, reply and decide supplier requests. Catalog names support line lookup. No patient records, ledger, internal inventory or staff directory. |
| System admin | Staff, active status, branches, product maintenance, receipt settings, websites, events and encrypted backup controls. Cannot post sales, bypass clinical checkout or approve operational requests through the admin role. |

All signed-in users can view their session and change their own password. Activating a staff row requires separate password provisioning. Roster updates revoke that user's sessions. Self-deactivation or self-demotion is rejected, as is removing the last active administrator. Verify another provisioned administrator before personnel changes.

Customer access is based on customer_branches. Migration backfills from prior transactions and prescriptions. Customers without branch evidence require operator review. Shared customer demographics and catalog definitions are business-wide. Quantities, collections, credit and points are branch scoped during checkout. Receipt ownership uses staff_id and preserves the historic name. Supplier membership is checked again on commands. Cross-branch transfers post only through their state machine.

Authorization logic lives in internal/httpapi, internal/service and internal/repository/read.go. Add new operations only through a matching server route, field allowlist, permission rule, object-scope predicate, transaction and test. No generic table-write API is exposed.
