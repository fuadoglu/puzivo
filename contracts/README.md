# API contract

[OpenAPI 3.1](openapi.json) defines 71 operations across 65 paths. Each operation links to product requirements via `x-requirements`. Run `pnpm lint:contracts` and `node scripts/validate-foundation.mjs`. P06 owns generated clients, handler parity and HTTP authorization and validation tests.

- Geographic boards resolve an explicit UTC period and country or region. Authenticated near-me queries use the session player. Private league rankings have their own member endpoint.
- Account deletion uses an authenticated request with a scoped status receipt. Export requires the owning account and issues an expiring download URL only for a ready export.
- Private puzzle invites grant scoped authenticated access. The server verifies all authorization conditions again before issuing private media URLs.
- Ad opportunities authorize a single delivery channel, or return 204 no fill. Direct billing depends on server validation of the frozen metric and exact fixed-point accounting. The contract defines events for review and aggregate reporting.

Role, MFA, membership, idempotency and trusted geo checks are mandatory wherever applicable. Bind mutation keys to actor, operation and body digest. Return 409 on a mismatched retry. Redact expiring secrets and use `private, no-store` for responses with credentials, private media or personal state. No API is deployed by this contract.
