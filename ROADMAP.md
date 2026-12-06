# Dependency-aware execution

The [task registry](tasks/registry.json) is the authoritative dependency graph. [STATUS](STATUS.md) records the current checkpoint. Phase gates require their own verification evidence. The [50% execution plan](plans/MILESTONE-50.md) tracks the current path to 30 verified tasks.

| Phase | Scope and dependencies |
|---|---|
| P01 | Reproducible portable toolchain, CI, provider limits, and independent native build verification. G1 requires them all. |
| P02 | Pure portrait engine, moves, seams, generator, replay and Relax difficulty. Starts after the portable toolchain. G2 requires seeded properties and Node, browser and Hermes vectors. |
| P03 | First playable UX, gestures, completion, navigation, accessibility and usability on real devices. G3. |
| P04–P05 | Design system, i18n/RTL, offline persistence, bundled catalog and outbox. |
| P06 | Database, generated API, transactional RPCs and RLS. Schema and contract work can proceed alongside the engine. Replay-dependent mutations follow the engine replay task. |
| P07–P10 | Identity and geography, media/admin pipeline, official rankings, leagues and invitations. |
| P11–P12 | Local and private photos, hosted moderation, direct ads and native consent-gated AdMob. Hosted features require their own policy and operational checks. |
| P13 | Control Center RBAC, operations and real metrics. G4 encompasses functional phases P04–P13. |
| P14 | Security, real device performance, privacy/compliance and recovery drill. G5–G7. |
| P15 | Staging, signed builds and owner release approval for G8. After approval, verify staged rollout, monitoring and response. |

Create scoped acceptance and verification evidence before promoting a task. P01 portable verification does not imply native launch evidence. G8 depends on G0–G7 and prepublication release evidence. Post-release operations have a separate task dependency on G8.
