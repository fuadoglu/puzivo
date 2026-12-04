# Project status

## 2026-12-04 checkpoint

The hardened foundation, portable toolchain (P01-001), and deterministic engine (P02-001 through P02-006) are verified. G0 and G2 passed. The [task registry](tasks/registry.json) and [verification report](reports/verification/2026-12-04.md) carry the exact revisions, commands and scope.

- **P01-002 in progress.** The read-only foundation, workspace and database workflows pass local workflow lint. The updated workflow has no remote run, and main has no applicable required-check rule. The successful GitHub run at the original revision covered foundation checks only.
- **P01-003 and P01-004 blocked.** Published vendor quotas were reviewed. Account billing and usage controls still need evidence. iOS needs full supported Xcode. Android needs SDK 37 and an emulator or a development device. Both mobile Hermes exports passed. G1 still requires the actual native builds and launches.
- **P06-001 and P06-002 in progress.** Identity and account lifecycle migrations passed on disposable Supabase PostgreSQL using both fresh and populated upgrade paths. The OpenAPI client is generated and tested. The remaining schema, transactional RPCs, real HTTP handlers and authorization tests remain open.
- **Next dependency-ready work.** P03-001 first playable puzzle and visual validation, plus continued P06-001 and P06-002. First-play verification requires a rights-cleared curated image, offline play and applicable device evidence. P03 through P15 remain unverified outside the partial P06 work recorded above.

The branch remains local. No production environment or live data was changed, and no paid resource was provisioned. Release remains gated by the [owner decisions](docs/operations/OWNER_DECISIONS.md) and [G8](quality/gates.json).
