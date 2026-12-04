# Project status

## 2026-12-04 first-play and P06 checkpoint

G0 and G2 are verified. P01-001 and P02-001 through P02-006 retain their verified status. The [task registry](tasks/registry.json) controls task state.

- **P03-001 implemented, native verification pending.** Tipsoo Lake starts directly as a deterministic 2×3 Relax puzzle in web and Expo. Chromium verified touch swaps, drag, keyboard play, completion and offline reopening after the web shell was cached. iOS and Android exports include the bundled photo. Full native launch evidence remains blocked. G3 remains open.
- **P06-001 and P06-002 in progress.** The Worker now serves public bootstrap and country reference data, signed-in official challenge discovery and own-session result polling alongside catalog and own-profile reads. Supabase migrations add sealed geography snapshots and official puzzle, schedule, session and result tables. Fresh and populated upgrades and all six reads were checked against local Supabase. [P06 verification report](reports/verification/2026-12-04-p06-discovery.md).
- **P01-002 in progress.** Workflow lint passed locally. The updated workflows still need a remote run and required-check enforcement.
- **P01-003 and P01-004 blocked.** Provider account controls remain unverified. Supported native build environments and device launch evidence are still required for G1.

Continue the remaining P06-001 schema and P06-002 contracts while native device verification is blocked. Sharing, advertising and operations tables remain open. P06-003 session issuance, score submission and other atomic mutations require verified schema and contracts. P06-004 still requires the full cross-role review. Release approvals remain in the [owner decision register](docs/operations/OWNER_DECISIONS.md). See the [first-play verification report](reports/verification/2026-12-04-first-play-and-reads.md) and the [foundation checkpoint](reports/verification/2026-12-04.md).
