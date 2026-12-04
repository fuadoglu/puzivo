# Pre-Codex foundation audit — 2026-12-04
Status: design-level audit and baseline authored; no application build, benchmark, legal clearance, real device testing or paid account provisioning performed. Official source entry points in SOURCES.md; current exact version compatibility and quota verification are P01 evidence requirements. Search retrieval did not provide usable detailed source excerpts in this session, so do not represent version/price assumptions as verified.
## Corrections to earlier concept
1. Merge locking could make board unsolvable: visual groups never lock, single swap always available; group disjoint translation defined, optional pending UX.
2. Guest offline cannot get globally unique numeric ID without server: local random identity first, permanent number on sync.
3. Locale, current geo and residency differ: separate fields, unknown targeted ads fail closed, no GPS.
4. Time scoring across devices can be unfair: freeze challenge, server deadline, separate web until integrity verified; replay is not proof human.
5. Private invite sharing cannot remain local: explicit upload to quarantine/private storage, membership and signed URLs; local-only separate.
6. Sharp cannot be assumed runnable in Workers; isolated Node media processing, local CLI initially, hosted UGC worker is release blocker.
7. Free quotas not production SLA; budget guardrails, independent restore, owner approval for paid upgrade.
8. AdMob is native not web; direct ads share a cap, consent/age gate, viewability not served, atomic budget reservation.
9. 30 languages require translation QA; RTL chrome only, no mirrored game.
10. Avoid scope explosion: no live duel/chat/public discovery at launch; Glicko only for real duels later.
11. Public repository risk: recommend private; no secrets or actual abuse thresholds stored here. Visibility unchanged.
12. Legal trademark, content licenses, age classification, privacy/advertising market compliance unresolved; owner review before release.
## Decision status
Owner-fixed: PUZIVO, puzivo.me, portrait, guest optional registration, global/country rankings, personal leagues/custom invited photos, direct geo ads, automatic difficulty, free-first. Design baseline: 2:3, group swap rules, score formula, stack, 30 locale candidates, caps, initial scope. Validate via prototypes and ADR; no implementation evidence yet. 
Hard blockers by gate: P01 exact native SDK matrix and free quota/processor options; P03 real UX/device validation; P11 trusted UGC moderation/processing; P12 audience/consent policy and AdMob credentials; P15 owner store/legal/domain/deployment authorization. No need to block pure local engine on external accounts. 
