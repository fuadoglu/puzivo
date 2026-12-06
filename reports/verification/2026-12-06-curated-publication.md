# Curated catalog verification

P08-004 and AT-MEDIA-004 passed on implementation commit `04c32c25cabb4d15c9265a48f6a8b6c7c3cf3c40`.

- Disposable Supabase Auth and PostgREST issued real TOTP sessions and verified the publication role matrix, cross-role direct RPC denial, concurrent retries and conflicts, scheduling and cancellation, country eligibility, and expiry. After archive, the earlier official challenge vanished from discovery and a different player could no longer start it. The correct earlier image stayed readable and the accepted result retry still resolved to the original result. The edge metadata and R2 binding were supplied by the test harness using synthetic WebP fixtures.
- The PostgreSQL 17.11 suite passed 871 assertions across fresh and populated upgrade paths, restoration and concurrent accounting. The new catalog suite enforced immutable receipts and the public/API privilege tests. Existing UGC and advertising switches stayed disabled.
- `pnpm check` passed formatting, lint, the API contract, typechecks, and unit and property tests. Catalog API routes add no frontend text or controls.

Self-review checked TOCTOU on role revocation, key reuse across assets, immutable path conflicts, archive before activation, expired licensing, and geo/header injection. Asset mutations serialize and projection queries return up to 51 rows. Image delivery performs one database eligibility check and one R2 read per allowed request. The private origin prevents URL sharing from bypassing territory restrictions. The hosted deployment must keep the response uncached by external intermediaries and must not attach a direct public R2 route. IP geography cannot establish residency.

Hosted staging and the CDN smoke test, provider quota and alarms, and production load remain unverified. No hosted storage or deployments were changed. [Publication ADR](../../docs/adr/0021-curated-catalog-publication.md) · [R2 conditional writes](https://developers.cloudflare.com/r2/api/s3/conditional-operations/).

A separate local Wrangler 4.171.0 bundling check using `--dry-run` passed at 74.65 KiB uncompressed and 17.29 KiB gzip. The repository configuration has no hosted bindings. [Cloudflare bundling documentation](https://developers.cloudflare.com/workers/wrangler/bundling/).
