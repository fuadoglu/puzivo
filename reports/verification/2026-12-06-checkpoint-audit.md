# Audit of the 30% checkpoint

Audited integration commit `0b0b97a1d2a142c18a6d5636580e7935ee03f51a`. Follow-up fixes are in `cc1b5e23c567e86c34452ebcc95f9fd6fcee5c71`. The registry still records **18/59 verified tasks (30.5%)**. All 18 linked acceptance tests are verified and all 28 distinct evidence revisions for these items are ancestors of the integration commit. Release gates G0 and G2 are verified. G1 remains blocked by P01-003 provider controls. G3–G8 need their own outstanding verification.

## Results

| Area | Evidence |
| --- | --- |
| Workspace | Pinned install, formatting, lint, generated API types, typecheck and automated tests exited 0. The audited fix passed 14 foundation tests and seven media tests. |
| Engine and web | The production engine passed the 100,000-case seeded property suite. All 24 standalone Hermes vectors passed and all five browser scenarios passed, including offline first play. iOS and Android JavaScript exports built successfully. |
| PostgreSQL | The blueprint check and the disposable Supabase 17.11 database suite exited 0. Fresh migration, populated upgrade, rollback and restore completed. There were 843 passing pgTAP assertions across the database suite, including the disabled UGC and ads flags. |
| HTTP and authorization | Fresh disposable Supabase Auth and PostgREST integration exited 0. Private sharing and leagues, moderator and staff access, advertiser TOTP, ranked concurrent replay handling and unchanged state after denied writes were checked. |
| Native | All four native jobs passed on integration commit `6f8dbb6`, covering development smoke and clean offline first play on each platform. The application source, shared game and first-play packages and native harness match that revision. The native re-run for the 30% commit was still running when observed. [Passing native run](https://github.com/fuadoglu/puzivo/actions/runs/47575248063) · [30% re-run](https://github.com/fuadoglu/puzivo/actions/runs/47600737473). |
| Secret detection | Upstream Gitleaks 8.30.1 with its release checksum verified reported no matching secrets across 74 commits reachable from the local refs. |
| Dependency audit | Current audit output reported two moderate advisories and zero high or critical advisories. The high-severity threshold exited 0. The advisories affect Expo Fingerprint's pinned minimatch 10.2.6. The current fingerprint release still requests the 10.x range. The two affected advisories require a later major, so this audit leaves the Expo dependency pinned pending compatibility verification. [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) · [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4). |

## Corrections and current scope

- Six requirement records had stale statuses despite their verified task and acceptance evidence. Synchronized them and added a regression test that detects the same discrepancy.
- The local media CLI now checks rights immediately before decoding and again after successful processing. An expired queue entry is rejected.
- The media CLI now stages a complete, flushed preview or bundle beside the intended output and links it into place atomically. In a three-way concurrent preparation, exactly one command created the output. Existing files stayed intact.
- Updated owner and milestone notes to reflect the completed virtual-device work and the current provider blocker.

A loopback-only routing probe enumerated the 75 OpenAPI operations. Forty-four registered handlers and 31 contracted paths or methods await implementation. This probes dispatch and does not establish feature acceptance. Among the remaining routes are account deletion/export, rankings, CDN publication and Control Center mutations. The staff RBAC task covers its server-side scope. Full Control Center screens remain P13-002.

This was a repository self-review. Physical-device G3 checks and owner-side provider, cost, policy, signing and release approvals remain open. The next dependency-ready catalog task is P08-004.

[Integration PR](https://github.com/fuadoglu/puzivo/pull/2) · [Baseline integration CI](https://github.com/fuadoglu/puzivo/actions/runs/47600737484).
