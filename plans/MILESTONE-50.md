# PUZIVO 50% execution plan

## Acceptance

Confirm at least 30 of the 59 registered tasks using their recorded acceptance criteria. The registry, requirements and acceptance test records must agree. For every newly verified task, check that machine evidence names an actual source revision and that required prerequisite tasks are verified. Push verified changes to the existing draft PR. Calculate the result again from the registry on the pushed head.

## Baseline and delivery order

Started 2026-12-06 with 20 of 59 verified on `bbbeb75373765e144d3742da6cc93d4d0230969d`. The following ten tasks form a complete path to 30. P01-003 is an independent alternative when project account evidence arrives. Continue from the first row with satisfied prerequisites. The quality gates in `quality/gates.json` retain their own criteria.

| Task | Deliverable and proof | External dependency |
| --- | --- | --- |
| P11-001 | Local photo selection, portrait crop, solve and return to saved starter. Verify real picker/solve on both native platforms and zero photo HTTP traffic online and offline in Chromium and WebKit. | Native CI runners. |
| P03-002 | Drag, target preview, one-handed layout and safe cancellation. Record left- and right-hand trials on small physical devices, including outside drops. | Physical iPhone and Android access. |
| P03-003 | Persist the final board before celebration. Offer voluntary next, share or exit and verify relaunch and no forced transition. | P03-002; P05-001 already verified. |
| P03-004 | Play, Compete and Profile navigation with clear empty and failure states. Observe first-run task discovery without coaching. | P03-003; participants for usability acceptance. |
| P03-005 | Font scaling, contrast, RTL, reduced motion and labelled controls. Test VoiceOver, TalkBack and hand use on named devices. | P03-004; named physical devices. |
| P04-001 | Manual, ordered device, country and English locale resolution. Validate BCP 47, separate geo state, and 30 candidate key sets. | Portable resolver work is separable. Final implementation and promotion follow the registry and the P04-001 plan. |
| P04-002 | Share light/dark, semantic tokens, touch targets and safe-area layouts. Run phone-size, long-label and RTL visual regressions. | P03 accessibility and P04-001. |
| P04-003 | Review real translations, ICU plurals and date and number formatting. Enable only locales with coverage and linguistic evidence. | P04-002; reviewers for affected locales. |
| P05-002 | Bundle 20–30 licensed portrait images with rights and version records. Enforce bounded cache eviction and preserve the active puzzle offline. | P03 acceptance, P05-001, and cleared asset rights. |
| P05-003 | Add durable outbox, idempotent retries and versioned conflict handling. Verify network interruption, duplicate requests and score isolation. [Sync plan](P05-003.md). | P05-002 and existing API boundaries. |

P01-003 needs read-only project quota and alert evidence for the intended provider accounts. Gather account-specific values without creating resources or changing billing. Keep the release approval, moderation/upload and advertising gates active. [Provider evidence plan](P01-003.md).

## Work and verification

1. Recheck live GitHub jobs on the current head. Diagnose the exact failing or incomplete native step. Test the correction without widening app permissions.
2. Run `node scripts/validate-foundation.mjs`, `node --test scripts/foundation.test.mjs`, `pnpm check`, and the applicable browser, native, Supabase and permissions checks for each implementation.
3. Record requirements, test IDs, observed failures, command results, source revisions and pending proofs in the task plan and evidence reports. Update STATUS after verified changes. Push the scoped branch and the draft PR head.
4. Run `node scripts/validate-foundation.mjs --verify-evidence-history` from a full checkout of the pushed revision. Check at least 30 live VERIFIED statuses, passing mandatory checks and the expected CI on that revision.

## Current risks and handoff

iOS development job 145963175220 served a valid Metro bundle but the simulator stopped at the OS confirmation to open PUZIVO. Android release job 145963175366 failed twice to resolve the pinned Foojay Gradle plugin before compile. The release checks for the earlier autosave milestone already passed. Keep native picker acceptance pending until the complete photo flow is observed on both platforms.

The development smoke now handles the exact launch prompt on iOS. The Android workflow retries only the known marker error using a temporary Maven repository restricted to Foojay 1.0.0. All four portal downloads passed their SHA-256 checks. A fresh-cache offline Gradle 9.5.0 composite build loaded the pinned settings plugin from that repository and exited 0. That check exercises resolution independently of the pinned Android runner, which still needs its own compile and smoke results. Foundation validation, 14 reference tests and the workspace check passed locally on 2026-12-06.

2026-12-06. The P04-001 portable resolver and the web adapter passed five unit tests and the browser regression checks. A WebKit drag cancel defect surfaced during validation and was corrected. Keep the native adapter, preference persistence, catalog checks and physical gesture acceptance open. [Local evidence](../reports/verification/2026-12-06-locale-resolution.md).

2026-12-06. Added P03-003 commit-order and offline reopening checks for the current starter. Verified the solved state stays hidden until the final write commits, then survives a browser restart with an intact image. [Completion verification](P03-003.md).

2026-12-06. The exact Gradle 9.4.1 build-tool binary matched the official SHA-256. It passed the offline Foojay composite build with a fresh Gradle user cache, using local JDK 24. The hosted Android job continues to own full SDK/NDK compilation and emulator acceptance under JDK 17. [Gradle distribution checksums](https://gradle.org/release-checksums/).

2026-12-06. The history audit passed all 32 distinct source revisions referenced by the task, test and gate registries. The validator also rejects a well-formed report from a revision absent from the current history. Foundation reference tests passed all 15 cases. The archive-compatible foundation validation remains available without the Git audit switch.

2026-12-06. The corrected iOS development check passed all native smoke assertions. Cancelled the duplicate release job with the superseded photo fixture after the other jobs in that run completed. The new release candidate's iOS picker test has started. The separate [player message catalog](P04-001.md) includes current web and native views, validation and accessibility labels. The two draft translations await linguistic review.

2026-12-06. Web and native player preferences now use local-only persistence and ignore unshipped catalogs. Application checks and offline browser coverage passed on the scoped branch. The P11 picker runs continue on the draft PR revision with the reachable photo entry and published Android fixture. [Locale verification](../reports/verification/2026-12-06-local-language-preference.md) · [Native verification](https://github.com/fuadoglu/puzivo/actions/runs/47631598849).

2026-12-06. Completed the web starter cache portion of P05-002 while the native photo run continued. Chromium and WebKit reopened the saved board after a partial deployment, rollback and restoration of an evicted static cache. Native catalog acceptance and cleared asset rights remain open. [Web cache evidence](../reports/verification/2026-12-06-web-starter-cache.md).

2026-12-06. Prepared and measured a 23-image starter pack using the current Tipsoo puzzle and 22 additional public-domain National Park Service photographs. The source and output checks passed and the owner approved the selected crops and credits. Pack acceptance remains open. [Review report and preview](../reports/verification/2026-12-06-starter-candidate-review.md).

2026-12-06. The approved pack is wired into Relax. Both browser engines passed offline catalog play and reopening without affecting the current starter board. Both native exports include all 23 portraits. Native release execution and P03 acceptance still determine P05-002 promotion. [Pack verification](../reports/verification/2026-12-06-offline-starter-pack.md).

2026-12-06. Added review drafts for Arabic and both Chinese scripts. The current player surface now has six complete key sets. The release catalogs and P03 prerequisites retain their existing approval requirements. [Locale verification](../reports/verification/2026-12-06-locale-draft-expansion.md).

2026-12-06. German, Spanish, French and Russian added another four complete review catalogs. The local Supabase API and fresh, upgrade and restore suites also passed on the same development line. [Locale verification](../reports/verification/2026-12-06-locale-draft-expansion.md) · [Supabase regression](../reports/verification/2026-12-06-checkpoint-audit.md#offline-pack-and-locale-regression).

2026-12-06. Completed the current player message drafts for all 30 candidate locales. Automated tests passed for key coverage and release exclusion. Native and linguistic review and the original task prerequisites remain in place. [Coverage evidence](../reports/verification/2026-12-06-locale-draft-expansion.md).

2026-12-06. The Android release catalog test now has verified network-off play and restore evidence. The catalog browser tests also passed using smaller gallery previews. The native iOS catalog and P03 device criteria remain open. [Pack verification](../reports/verification/2026-12-06-offline-starter-pack.md).

2026-12-06. Added shared system appearance, contrast checks and a narrow offline RTL browser regression. Expo and browser builds passed. Both native appearance use and the P03 device criteria are still required before acceptance. [Appearance verification](../reports/verification/2026-12-06-player-appearance.md).

2026-12-06. The Android replay correction and local photo passed on a fresh offline release install. A separate production web benchmark verified 24 offline reloads and recorded first playable timing. The benchmark leaves P14-002 and G6 open for the complete performance suite. [Android release](https://github.com/fuadoglu/puzivo/actions/runs/47635792121/job/146038533146) · [Benchmark](../reports/verification/2026-12-06-web-starter-benchmark.md).

2026-12-06. P11-001 passed its last check on iPhone 17 Simulator. Verified progress is 21 of 59 tasks (35.6%). The next nine tasks on this path depend on completing the small-device P03 trials. P01-003 remains independently blocked on the owner provider account evidence. [iOS acceptance](../reports/verification/p11-local-photo-ios-2026-12-06.json).

2026-12-06. Both native release builds passed the independently installed starter, catalog and system photo scenarios on the same catalog revision. The simulated iOS catalog selected, previewed and restored its board offline, then restored the saved starter. P05-002 still depends on the P03 device checks. The existing draft PR contains P11-001 verification and passed Foundation, Workspace and Database. [Native matrix](https://github.com/fuadoglu/puzivo/actions/runs/47636379573) · [Draft PR checks](https://github.com/fuadoglu/puzivo/actions/runs/47640438656).

2026-12-06. Both targeted release appearance jobs and both release hand-label jobs passed on named virtual devices. Publish the tested app line in the existing draft PR with the iOS development-confirmation correction and required evidence audit. Use the merge commit to retain the earlier draft history. Verified progress is 21 of 59. Physical P03-002 and account-specific P01-003 acceptance remain open. [Appearance matrix](https://github.com/fuadoglu/puzivo/actions/runs/47650262787) · [Hand label matrix](https://github.com/fuadoglu/puzivo/actions/runs/47651912833).

2026-12-06. Fixed a completion announcement reproduced when the curated starter ran offline after IndexedDB failed to open. Both browser engines preserved the solved photograph, storage warning and replay. Shared session and SQLite regressions and both native exports passed. P03-003 remains subject to P03-002. Both dependency-ready tasks still require external evidence. [Storage verification](../reports/verification/2026-12-06-first-play-completion-storage.md).

2026-12-06. Corrected a web gesture found by a 320-pixel two-finger trial. The second finger now cancels a pending drag outside the puzzle and preserves the current selection and board. Chromium and WebKit regression totals passed. The actual P03-002 hand trials remain the next acceptance. [Gesture verification](../reports/verification/2026-12-06-first-play-gestures.md#second-finger-outside-the-web-board).

2026-12-07. Both integrated development builds and both clean offline releases passed, including the catalog and local-photo scenarios. On the newer app revision, an Android first-play launch failure did not reproduce with the diagnostic harness. The targeted rerun passed all three offline scenarios. The next iOS release rerun is queued separately. The exact registry remains at 21 of 59. The device and provider-account evidence are still the two external prerequisites. [Native and Supabase audit](../reports/verification/2026-12-06-checkpoint-audit.md#release-launch-diagnostics).

2026-12-07. Corrected a title that overflowed at 200% text size on a 320-pixel web viewport. Production browser checks confirmed offline catalog play, compact mode and physical grid order in both layout directions. Integrated the web change and passing Android diagnostics in the draft without changing the registry or acceptance requirements. [Web text reflow verification](../reports/verification/2026-12-07-web-text-reflow.md).

2026-12-07. The Ubuntu Workspace found the Relax label overflowing at the same scale when the font was wider. Reproduced the widths in an isolated Linux environment, corrected the banner, and verified all 23 titles in both local engines with that font. The hosted Foundation, Workspace and Database retest passed, including all 19 browser cases. [Linux verification](../reports/verification/2026-12-07-web-text-reflow.md#linux-header-follow-up) · [Hosted checks](https://github.com/fuadoglu/puzivo/actions/runs/47700196138).

2026-12-07. Kept native offline catalog navigation usable when automatic-resume storage cannot be written. All six storage tests, Android and iOS Hermes exports and the scoped hosted Foundation, Workspace and Database checks passed. The browser now has a test for returning offline after a full process restart. The targeted Android release passed its three clean offline suites. The targeted iOS release and physical storage-pressure trial remain open. [Resume recovery evidence](../reports/verification/2026-12-07-native-catalog-storage-recovery.md).

2026-12-07. Fixed compact web photo grids that fell below 48-pixel touch targets on a short screen with enlarged text. Both engines confirmed square tiles, preview proportions and offline swaps for all three supported grids. The browser result advances P03-005 implementation while physical P03-002 and owner-account P01-003 evidence remains outstanding. Verified progress is 21 of 59 tasks. [Browser verification](../reports/verification/2026-12-07-web-text-reflow.md#compact-local-photo-grids).

2026-12-07. P03-005 web contrast now retains photo seams, pressed-control cues and distinct focus, selection and drag-target outlines offline in both browser engines. Physical and native assistive-technology acceptance still applies. The verified task count remains 21. [Contrast verification](../reports/verification/2026-12-06-player-appearance.md#web-system-contrast).

2026-12-07. Both targeted native release jobs passed with first play, catalog resume and system photo play offline on the same mobile source. The catalog test evidence is now linked to P05-002. The browser also passed cancellation of a mouse drag during touchscreen input. The physical gesture trial and account-specific quota evidence remain the next registry prerequisites. [Catalog evidence](../reports/verification/p05-native-catalog-resume-2026-12-07.json) · [Gesture verification](../reports/verification/2026-12-06-first-play-gestures.md#a-touchscreen-contact-during-a-mouse-drag).

2026-12-07. Completed the device-independent usage and alert checker for P01-003. It validates a private provider snapshot and reports thresholds and missing alerts without outputting the input amounts. Rechecked public planning limits and recorded the live account blockers. The 21 verified tasks are unchanged until the PUZIVO account and alert evidence is available. [P01-003 evidence](../reports/verification/p01-provider-usage-2026-12-07.json).
