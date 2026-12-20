# Defensive review before implementation

Scope includes both dashboards, public rendering, CMS preview and import, the API, the private local MySQL installation and deployment instructions. Review references are [OWASP Top 10 2025](https://top10.owasp.org/2025/) and [API Security Top 10 2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/). Severity reflects the impact if deployed with real records. These are code and configuration observations, not evidence of compromise.

| Initial risk | Observation | Planned control |
| --- | --- | --- |
| Critical | Development role selection is enabled locally. A loopback API can still be reached through a public Next proxy. | Confine profiles to an isolated test database, use individual sign-in everywhere else. |
| High | Basic credentials in AUTH_USERS would store plaintext passwords. Eight-hour JWTs have no server-side revocation, rotation, logout or attempt limits. | bcrypt credential records, short access sessions, single-use refresh, throttling, revocation and password management. |
| High | General CRUD grants cover both working and test databases. Restore replaces audit and financial rows. Restore points and downloads contain clear patient data. | Separate accounts, append-only events, protected ledgers, authenticated encryption and restricted recovery. |
| High | Audit text comes from submitted details. Database errors and panic stacks are logged. Failures have no durable correlation. | Server-selected event fields, correlation IDs, safe errors and restricted logs. |
| High | Wide DTOs accept unrelated properties. Product edits, receipt references and request details require additional role and state checks. Workspace projections expose unnecessary customer and supplier fields. | Allowlist command schemas, minimize reads and enforce server ownership and financial invariants. |
| Medium | Session middleware fails open on service errors. A custom header alone is the cross-origin write check. No deployment policy for headers, request budgets or production transport. | Fail closed, exact origins, bounded requests, security headers and TLS deployment. |
| Medium | Browser stores preferences, locale, editor selection and publication signals. Earlier deployments may retain legacy local records. CSV, printable views, website documents and embedded media cross trust boundaries. | Keep authentication out of script storage, limit media and destinations, preserve React text rendering and isolate sessions. |
| High if networked | Private local MySQL uses a passwordless administrative socket under an OS-private directory. App runs as a dedicated account. | Keep socket private, separate administrative provisioning and production accounts, reject root and insecure remote DSNs. |

No credentials were copied into this document. The local environment file was ignored and mode 0600. A filename-only review of configuration references found no need for client-side secrets. This is not a full historical secret scan. Prioritize access control, credential lifecycle and integrity before deployment.

## Remediation review on 2026-12-19

| Finding | Local disposition | OWASP review areas (web 2025 / API 2023) |
| --- | --- | --- |
| Profile selection and session lifecycle | Working profiles disabled. Individual bcrypt credentials, rotating database sessions, revocation and login throttling implemented. | A07 / API2 |
| Grants, recovery and financial integrity | Separate restricted principals, protected ledgers, encrypted snapshots, constrained online restore, stable receipt ownership and unique payment references implemented. | A04, A08 / API6 |
| Logging and exceptions | Added server-defined append-only events, correlation IDs and safe failures. External alerting and privileged operator oversight remain deployment responsibilities. | A09, A10 / API8 |
| Input, role and ownership checks | Added command and field validation, branch membership, scoped reads and role checks. Review new resource lookups and CMS rendering at every release. | A01, A05 / API1, API3, API5 |
| Browser, proxy and request limits | Fail-closed session guard, origin checks, CSP, request bounds and local throttling implemented. Clear old browser data on shared devices. Gateway limits and TLS still required. | A02, A06 / API4, API8 |
| Database administration | Application rejects root. Local administrative socket remains private and passwordless. Do not copy that setup to production. Require authenticated, separately controlled DBA access. | A02 / API8 |

See [verification and outstanding checks](SECURITY_TESTING.md). These mappings identify review areas, not certification. Treat exposed administrative access, real data in fixture environments or missing transport protection as release blockers.
