# Project status

## 2026-12-04 first-play and P06 checkpoint

G0 and G2 are verified. P01-001 and P02-001 through P02-006 retain their verified status. The [task registry](tasks/registry.json) controls task state.

- **P03-001 implemented, native verification pending.** Tipsoo Lake starts directly as a deterministic 2×3 Relax puzzle in web and Expo. Chromium verified touch swaps, drag, keyboard play, completion and offline reopening after the web shell was cached. iOS and Android exports include the bundled photo. Full native launch evidence remains blocked. G3 remains open.
- **P06-001 and P06-002 in progress.** Campaign drafts, advertiser-scoped MFA listing and edits, emergency pause, and disabled ad delivery passed local Supabase tests. Campaign budgets use exact fixed-point accounting bounds. Previous slices cover private leagues, standalone private sharing and discovery reads. [Advertising verification](reports/verification/2026-12-04-p06-advertising.md) · [Private league verification](reports/verification/2026-12-04-p06-private-leagues.md) · [Private sharing verification](reports/verification/2026-12-04-p06-private-sharing.md) · [Discovery verification](reports/verification/2026-12-04-p06-discovery.md).
- **P01-002 in progress.** Workflow lint passed locally. The updated workflows still need a remote run and required-check enforcement.
- **P01-003 and P01-004 blocked.** Provider account controls remain unverified. Supported native build environments and device launch evidence are still required for G1.

Continue the remaining P06-001 schema and P06-002 contracts while native device verification is blocked. Operations schema and advertising eligibility, creatives, transactional accounting and reporting remain open. League seasons, standings, account cleanup and hosted workflows retain their dependencies. P06-003 session issuance, score submission and other atomic mutations require verified schema and contracts. P06-004 still requires the full cross-role review. Hosted photo sharing and ads default to disabled and retain their existing owner approvals. [Owner decision register](docs/operations/OWNER_DECISIONS.md) · [First-play verification](reports/verification/2026-12-04-first-play-and-reads.md) · [Foundation checkpoint](reports/verification/2026-12-04.md).
