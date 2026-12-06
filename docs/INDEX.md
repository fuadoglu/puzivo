# Normative specification index
Read [product](product/PRODUCT_SPEC.md), [UX](ux/UX_SPEC.md), [game](game/GAME_RULES.md), [architecture](architecture/TECHNICAL_ARCHITECTURE.md), [data/API](architecture/DATA_API.md), [identity/geography/localization](product/IDENTITY_GEO.md), [competition/social](product/COMPETITION.md), [media](product/MEDIA.md), [advertising](product/ADVERTISING.md), [admin](product/ADMIN.md), [security](security/THREAT_MODEL.md), [infrastructure](infrastructure/COST_BUDGET.md), [quality](testing/QUALITY.md), [audit](audit/FOUNDATION_AUDIT.md), [sources](audit/SOURCES.md). Root ROADMAP and STATUS control execution. All numerical UX and load targets are hypotheses until measured. Accepted design baselines may change via ADR with evidence; owner constraints may not.

## Foundation 2.0
[Requirements](../specs/requirements.json), [task registry](../tasks/registry.json), [acceptance tests](../quality/acceptance-tests.json), [traceability](../quality/TRACEABILITY.md), [quality gates](../quality/gates.json), [OpenAPI](../contracts/openapi.json), [technology evidence](architecture/TECHNOLOGY_MATRIX.md), [database blueprint](architecture/DB_BLUEPRINT.md), [state machines](architecture/STATE_MACHINES.md), [agent protocol](architecture/AGENT_PROTOCOL.md), [screen matrix](ux/SCREEN_MATRIX.md), [access matrix](security/ACCESS_MATRIX.md), [data lifecycle](security/DATA_LIFECYCLE.md), [runbook](operations/RUNBOOK.md), [owner decisions](operations/OWNER_DECISIONS.md), [V2 audit](audit/FOUNDATION_V2.md).

## Executable blueprints and planning
[Execution plans](../PLANS.md), [SQL draft](../specs/database/core.sql), [reference game](../specs/reference-engine.mjs), [reference domain](../specs/reference-domain.mjs), [verification evidence](../reports/foundation/2026-12-04.md). These are not production application components.

[Verification and contract decisions](adr/0003-verification-and-contract-boundaries.md) cover the portable/native split, release ordering and domain contract decisions.

The current [verification report](../reports/verification/2026-12-04.md) and [local development guide](operations/DEVELOPMENT.md) describe the tested workspace and migration commands.

[First play and scoped read decisions](adr/0004-first-play-and-scoped-reads.md) cover the starter asset, offline shell and P06 read boundaries.

[Bootstrap, geography and official competition read decisions](adr/0005-p06-discovery-and-results.md) cover the catalog token, regional mapping, challenge visibility and result ownership.

[Standalone private sharing decisions](adr/0006-p06-private-puzzle-sharing.md) cover the disabled default, authenticated grants, invitation retries and owner revocation.

[Private league decisions](adr/0007-p06-private-leagues.md) cover membership IDs, owner transfer, role limits and invitation admission.

[Advertising foundation decisions](adr/0008-p06-advertising-foundation.md) cover advertiser-scoped MFA, exact budgets, draft edits and disabled delivery.

[Identity bootstrap decisions](adr/0009-p06-identity-bootstrap.md) cover optional online provisioning, concurrent installation claims and private profile responses.

[Moderation intake decisions](adr/0010-p06-moderation-intake.md) cover report scope, atomic retries, write limits and player blocks.

[Creative provenance decisions](adr/0011-p06-ad-creative-provenance.md) cover advertiser ownership, immutable revisions and destination approval.

[Versioned contract decisions](adr/0012-p06-versioned-contract-verification.md) cover credential declarations, strict payloads and shared errors.

[Direct-ad accounting decisions](adr/0013-p06-direct-ad-accounting.md) cover fixed-point amounts, exact-once balance updates and verified settlement events.

[Private league season decisions](adr/0014-p06-private-league-seasons.md) cover UTC cadence, frozen schedules and standings snapshots.

[Official score ledger decisions](adr/0015-p06-official-score-ledger.md) cover accepted awards, bounded corrections and preserved audit history.

[Ranking-country history decisions](adr/0016-p06-ranking-country-history.md) cover sealed geography versions, confirmation intervals and independent locale and ranking fields.

[Private media job decisions](adr/0017-p06-private-media-storage.md) cover scoped objects, bounded processing leases and purge records.

[Ranked transaction decisions](adr/0018-p06-ranked-transactions.md) cover server-derived nonces, replay validation and atomic score awards.

[Control Center roles](adr/0019-control-center-roles.md) defines staff MFA, role scope and the role audit boundary.

[Local curated pipeline](adr/0020-local-curated-pipeline.md) describes queue, image normalization and revision boundaries.

[Curated catalog publication](adr/0021-curated-catalog-publication.md) describes staging receipts, geographic eligibility, archive semantics and the CDN origin boundary.

[Autosave before completion](adr/0022-autosave-before-completion.md) describes the persistence dependency and local storage boundaries.

[Local photo rounds](adr/0023-local-photo-round.md) documents the offline picker, crop and temporary image lifecycle.

[Local language preference](adr/0024-local-language-preference.md) records device language selection, persistence and the separation from account, ad and ranking geography.
