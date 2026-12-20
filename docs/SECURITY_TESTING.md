# Security testing and release checks

## Reproduction

Use a private disposable installation with synthetic records. Follow [the setup and test commands](../README.md) for migrations, fixture snapshot, per-table grants, Go and Playwright. The browser tests replace the test database. Never point them at a working installation. Remove temporary dumps and browser traces after inspection.

1. Run `npm run typecheck` and `npm run build`. In backend run `go mod verify`, `go vet ./...` and `go test -count=1 ./...` with TEST_MYSQL_DSN exported. Without that variable database checks can skip.
2. Start the disposable Go and Next services. Export TEST_SNAPSHOT and BASE_URL. Run `CHROME_CHANNEL=chrome npm test` from the project root.
3. Separately, disable test profiles, provision an active synthetic account with the password CLI and visit /dashboard signed out. Check the sign-in redirect, role, password change and invalidation of the previous session. Restore the disposable fixture.
4. Before deployment, test Secure cookie delivery over HTTPS, public port isolation, persistent monitoring, backup key recovery, service restarts and restoration into a clean private environment. Confirm operational accounts have only [the listed grants](../backend/grants.sql).

## Local results on 2026-12-19

| Check | Result and boundary |
| --- | --- |
| Clean MySQL installation | Passed migrations 001–004 and synthetic seed. Verified 6,584 sales with staff IDs and 12 customer-branch associations. |
| Go checks | Module verification, vet and database-backed tests passed. [Session and sale tests](../backend/internal/httpapi/api_test.go) cover authentication, expiry, revocation, refresh reuse, password changes, throttling, CSRF origin rejection, role and branch restrictions, strict inputs, request limits, sensitive projections and transaction integrity. |
| Next | Type checking and production build passed. |
| Chrome and API | 48 passed. [Security scenarios](../tests/security.spec.ts) include sign-out, literal text containing markup and punctuation, payment-reference conflict with no second stock change and encrypted backup restrictions. [Operations](../tests/operations.spec.ts) exercise role and record scope, stock changes and financial workflows. |
| Real credentials on test installation | Passed the separate password flow above. The old session returned 401 after password change. |
| Working installation | Anonymous workspace returned 401 and public Gelead returned 200. No real sales or patient records used for testing. |

Literal text round trips and parameter binding review provide limited SQL injection and XSS regression coverage. They do not establish safety across all renderers, imports or dynamic queries. Repeat scope tests for every new role, field and object lookup. Verify that denied operations leave protected data unchanged and that event records contain correlation IDs without request bodies.

## Outstanding release checks

Docker daemon unavailable during review. Image execution, vulnerability scanning, production network and TLS settings, managed storage encryption, external audit retention, distributed rate limits and disaster recovery remain unverified. Require an independent review before handling real patient information. Repeat these tests on every security change and update [the assessment](SECURITY_ASSESSMENT.md).
