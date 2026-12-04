# Project status

## 2026-12-04 first-play checkpoint

G0 and G2 are verified. P01-001 and P02-001 through P02-006 retain their verified status. The [task registry](tasks/registry.json) controls task state.

- **P03-001 implemented, native verification pending.** Tipsoo Lake starts directly as a deterministic 2×3 Relax puzzle in web and Expo. Chromium verified touch swaps, drag, keyboard play, completion and offline reopening after the web shell was cached. iOS and Android exports include the bundled photo. Full native launch evidence remains blocked. G3 remains open.
- **P06-001 and P06-002 in progress.** Added a versioned worldwide catalog and scoped own-profile projection with RLS. The Worker serves `GET /v1/catalog` and `GET /v1/profile`. Fresh and populated upgrade paths passed pgTAP, schema comparison and additive rollback checks. Both reads passed a disposable Supabase HTTP smoke. The remaining schema, handlers, critical transactions and cross-role review remain open.
- **P01-002 in progress.** Workflow lint passed locally. The updated workflows still need a remote run and required-check enforcement.
- **P01-003 and P01-004 blocked.** Provider account controls remain unverified. Supported native build environments and device launch evidence are still required for G1.

Continue remaining eligible P06 schema and contract work while native device verification is blocked. Release approvals remain in the [owner decision register](docs/operations/OWNER_DECISIONS.md). See the [first-play and P06 verification report](reports/verification/2026-12-04-first-play-and-reads.md) and the [foundation checkpoint](reports/verification/2026-12-04.md).
