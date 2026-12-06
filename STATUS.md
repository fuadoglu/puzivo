# Project status

## 2026-12-07 local provider usage review

The local provider check evaluates 50%, 70% and 85% usage thresholds, identifies missing observations and alert settings, and emits a summary without raw usage amounts or limits. Five focused tests and the workspace checks passed. Published limits and local verification are recorded under P01-003. The Supabase dashboard opened, but its visible organization had no project named PUZIVO. Cloudflare sign-in is awaiting account authorization. Account-specific evidence remains open. Verified progress is 21 of 59 tasks (35.6%). [Verification evidence](reports/verification/p01-provider-usage-2026-12-07.json) · [Usage review](docs/infrastructure/COST_BUDGET.md#local-usage-review).

Draft `5c568be` passed Foundation, Workspace and Database. [Hosted checks](https://github.com/fuadoglu/puzivo/actions/runs/47708043800).

## 2026-12-07 native offline release checks and web drag interruption

iOS and Android passed all three clean-install offline suites on the same native source, including first play, catalog resume and system photo play. Both jobs completed successfully. The catalog results are recorded under P05-002. The web player also cancels a mouse drag on an additional touchscreen contact, keeps the selected tile and board, and accepts the next single-pointer action after release. Chromium passed 24 cases and WebKit passed 21. Physical P03-002, P05 storage pressure and provider-account P01-003 remain open. Verified progress is 21 of 59 tasks (35.6%). [Native workflow](https://github.com/fuadoglu/puzivo/actions/runs/47701565654) · [Web gesture verification](reports/verification/2026-12-06-first-play-gestures.md#a-touchscreen-contact-during-a-mouse-drag).

The pushed draft `2a6d5e2` passed Foundation, Workspace and Database. [Required draft checks](https://github.com/fuadoglu/puzivo/actions/runs/47706589636).

## 2026-12-07 web system contrast

The web board keeps its photograph and two-tone seams in forced-colors and increased-contrast modes. It distinguishes keyboard focus, selection and the drag target by outline shape and underlines pressed controls. Chromium passed 23 cases and WebKit passed 21, including offline keyboard and drag moves. The latest targeted iOS simulator release is still testing first play. Physical P03-002 and provider-account P01-003 remain open. Verified progress is 21 of 59 tasks (35.6%). [Contrast evidence](reports/verification/2026-12-06-player-appearance.md#web-system-contrast) · [Targeted iOS job](https://github.com/fuadoglu/puzivo/actions/runs/47701565654/job/146246563560).

Draft `fd90c36` passed Foundation, Workspace and Database. The previous `c4b48c3` iOS offline test step passed and GitHub was still finalizing that job. The later storage-recovery run remained in progress. Wrangler could not authenticate for the read-only P01-003 account check. [Hosted checks](https://github.com/fuadoglu/puzivo/actions/runs/47705619178) · [iOS release progress](reports/verification/2026-12-07-native-catalog-storage-recovery.md#ios-release-progress) · [Provider evidence](plans/P01-003.md).

## 2026-12-07 compact web photo grids

In a 320 × 480 touch viewport with 150% text, the compact 24-piece web photo grid previously had 36-pixel tiles. All three photo grids now retain at least 48-pixel tiles in both writing directions and hand layouts at this viewport size. They keep square tiles, the selected preview proportions and working offline swaps. Chromium passed 21 cases and WebKit passed 19. Physical P03-002 and provider-account P01-003 remain open. Verified progress is 21 of 59 tasks (35.6%). [Browser verification](reports/verification/2026-12-07-web-text-reflow.md#compact-local-photo-grids).

The same build passed a separate 200% text audit in portrait and landscape in both engines. The pushed draft `4fa852e` passed Foundation, Workspace and Database. Its native matrix is pending. [Required draft checks](https://github.com/fuadoglu/puzivo/actions/runs/47704865543) · [Native matrix](https://github.com/fuadoglu/puzivo/actions/runs/47704865526).

## 2026-12-07 offline resume recovery

Reaching another puzzle or the starter no longer requires writing the optional automatic-resume marker. Six tests passed, including a read-only SQLite marker fixture. The browser has a separate regression for recovering a committed move after closing the entire process and reopening the same profile offline. Foundation, Workspace and Database passed on `cb6dfa9`, including all 20 Chromium cases. The targeted Android release also passed its three clean offline suites on source `481ffa1`. The targeted iOS release is in progress. Verified progress remains 21 of 59 (35.6%). [Recovery evidence](reports/verification/2026-12-07-native-catalog-storage-recovery.md) · [Hosted validation](https://github.com/fuadoglu/puzivo/actions/runs/47702546941) · [Targeted Android release](https://github.com/fuadoglu/puzivo/actions/runs/47701565654/job/146246563272).

## 2026-12-07 Linux enlarged text retest

The Linux Workspace reproduced header overflow at 200% text after the curated title fix. The Relax label now wraps within the banner, with its text size preserved. Chromium and WebKit passed all 23 approved catalog routes across five text sizes and both directions on the DejaVu Sans Linux test environment. Foundation, Workspace and Database passed on the corrected draft head `e609835`. Native execution continues separately, and the physical and provider-account acceptance requirements remain open. Verified progress is 21 of 59 tasks (35.6%). [Web verification](reports/verification/2026-12-07-web-text-reflow.md#linux-header-follow-up) · [Passing draft checks](https://github.com/fuadoglu/puzivo/actions/runs/47700536933).

## 2026-12-07 web text reflow and native diagnostics integration

At 200% text size the long approved catalog title now wraps within a 320-pixel mobile viewport. Chromium and WebKit passed both directions with compact board play and catalog navigation offline. All 19 Chromium and 17 portable WebKit cases passed. The integration also includes the native diagnostic capture tested in the successful Android release retest. The prior draft's iOS release job is running on `c4b48c3`. Physical P03-002 and provider-account P01-003 remain the two registry prerequisites. Verified progress is 21 of 59 tasks (35.6%). [Web verification](reports/verification/2026-12-07-web-text-reflow.md) · [Android rerun](https://github.com/fuadoglu/puzivo/actions/runs/47696755654/job/146231378484) · [Prior iOS release job](https://github.com/fuadoglu/puzivo/actions/runs/47693280215/job/146220419437).

## 2026-12-07 release launch diagnostics

Both development and both clean offline release jobs passed on integrated source `08430a8`. On the newer draft head `c4b48c3`, both development jobs passed. The Android release fixture passed offline catalog recovery and local-photo play but failed before the initial first-play launch completed and saved no diagnostic artifact. The scoped correction keeps console and Maestro diagnostics on failure. Its Android release rerun passed all three clean offline scenarios on the same app source. The newer iOS release rerun has its own result pending. Physical P03-002 and provider-account P01-003 still determine the next registry advances. [Verification log](reports/verification/2026-12-06-checkpoint-audit.md#release-launch-diagnostics) · [Integrated native jobs](https://github.com/fuadoglu/puzivo/actions/runs/47692165244) · [Scoped Android rerun](https://github.com/fuadoglu/puzivo/actions/runs/47696755654).

## 2026-12-06 second touch during a web puzzle drag

The web round now cancels the pending drag when a second finger lands off the board. The selected tile and board are preserved, and the next tap works. The production web build, all 17 Chromium cases and 15 portable WebKit cases passed. Physical P03-002 and provider-account P01-003 remain open. Verified progress is 21 of 59 tasks (35.6%). [Gesture verification](reports/verification/2026-12-06-first-play-gestures.md#second-finger-outside-the-web-board).

## 2026-12-06 offline completion and unavailable progress storage

A curated puzzle solved with unavailable storage still shows the intact photo, the storage warning and replay. The web and native views now use the same completion state. Chromium and WebKit passed the offline storage failure test. Workspace checks and both Hermes exports passed. Native runtime under storage failure and the P03 physical trial remain open. Verified progress is 21 of 59 (35.6%). [Storage verification](reports/verification/2026-12-06-first-play-completion-storage.md).

## 2026-12-06 draft native integration

Draft PR #2 now includes the approved offline catalog, system appearance, accessible hand controls and the verified iOS development launch correction at `08430a89168fb35e896f7dd5bfa10fbe4d4446bd`. Foundation, Workspace and Database passed on the merged head. The new native matrix is running. The separate reduced-motion branch passed four preference regressions and both Hermes exports. The complete P03 device trials and provider-account review remain open. [Draft PR #2](https://github.com/fuadoglu/puzivo/pull/2) · [Foundation workflow](https://github.com/fuadoglu/puzivo/actions/runs/47692165240) · [Native matrix](https://github.com/fuadoglu/puzivo/actions/runs/47692165244) · [Reduced motion plan](https://github.com/fuadoglu/puzivo/blob/bc803d8e3b3cac745b6b3a4890332600d31f7fff/plans/P03-005.md).

## 2026-12-06 both native appearance and hand label matrices passed

Android and iOS release jobs confirmed system light, dark and restored light offline and restored the saved puzzle. A separate release matrix passed both new visible hand labels, compact mode, catalog relaunch and local photo play. The narrower draft head passed both release jobs and reproduced the iOS development confirmation failure. The broader branch contains the launch correction verified in a targeted hosted job. P03-002 physical evidence and the P04 prerequisites remain open. Verified progress is 21 of 59 (35.6%). [Appearance matrix](https://github.com/fuadoglu/puzivo/actions/runs/47650262787) · [Hand label matrix](https://github.com/fuadoglu/puzivo/actions/runs/47651912833) · [Development diagnosis](plans/P01-004.md).

## 2026-12-06 Android appearance and hand label accessibility

Android release passed the offline light, dark and restored-light changes and reopened the saved board in dark mode. The iOS appearance job is still running. The hand toggle now shows the same short destination text used by its accessible name. The built web app passed 24 axe-core scans and 29 browser smoke cases across both engines. Both native exports passed, and a separate native release run checks the label change. Physical P03 checks and the P04 prerequisites remain open. [Android appearance](reports/verification/p04-android-appearance-2026-12-06.json) · [Hand label findings](reports/verification/2026-12-06-first-play-gestures.md#matching-the-visible-and-accessible-hand-labels) · [Native label retest](https://github.com/fuadoglu/puzivo/actions/runs/47651912833).

## 2026-12-06 required GitHub evidence audit passed

The required Foundation job checked full history and recorded GitHub job metadata for both the broader verification branch and draft PR #2. The broader run also passed Workspace and Database. A throwaway copy of the PR source rejected an actual Android job substituted for the required iOS evidence. The evidence validator and iOS release budget update are on the draft PR. [Broader workflow](https://github.com/fuadoglu/puzivo/actions/runs/47650818995) · [Draft PR Foundation job](https://github.com/fuadoglu/puzivo/actions/runs/47651057788/job/146086965977).

## 2026-12-06 native appearance and provider evidence

The targeted native appearance workflow is running on Android and iOS. It toggles the OS setting on clean offline release installations, checks the rendered background and control colors, and reopens the saved board. Local frame tests reject a stale palette, a blank frame and a cropped image. Provider documentation was refreshed and the read-only Supabase inventory found no PUZIVO-named project. Physical P03 and provider-account acceptance remain open. The registry stays at 21 of 59 verified (35.6%). [Appearance run](https://github.com/fuadoglu/puzivo/actions/runs/47650262787) · [Provider evidence plan](plans/P01-003.md).

## 2026-12-06 offline catalog passed on iOS and Android

The owner-approved 23-photo catalog passed on both native release builds in addition to Chromium and WebKit. Each native release job verified three clean installations with networking off. The catalog round recovered its own board on relaunch and restored the saved starter when closed. P05-002 retains its P03 prerequisites and physical storage-pressure and rendering checks. Verified progress remains 21 of 59 (35.6%). [Catalog report](reports/verification/2026-12-06-offline-starter-pack.md) · [iOS and Android matrix](https://github.com/fuadoglu/puzivo/actions/runs/47636379573).

## 2026-12-06 local photo verified on iOS

**Twenty-one of 59 tasks are verified (35.6%).** P11-001 passed browser privacy and both native release checks. On iPhone 17 Simulator, a clean offline installation solved and replayed Tipsoo Lake. The real system gallery then supplied a synthetic photo that was cropped and solved offline, and returning restored the saved starter. The separate iOS catalog release and small physical handset trials remain open. [iOS release evidence](reports/verification/p11-local-photo-ios-2026-12-06.json) · [50% execution plan](plans/MILESTONE-50.md).

## 2026-12-06 isolated Android release checks

The catalog integration branch passed the starter replay, smaller-preview catalog and system photo picker on three clean Android release installations with networking off. The earlier iOS release build solved the starter and reproduced the text-only replay error before reaching the catalog. The newer iOS release run includes the replay correction and runs each scenario independently. The physical P03 checks remain open. [Android release proof](reports/verification/p05-p11-native-android-isolated-2026-12-06.json) · [Earlier iOS result](reports/verification/p05-catalog-ios-replay-interruption-2026-12-06.json) · [iOS release retry](https://github.com/fuadoglu/puzivo/actions/runs/47636379573/job/146040411214).

## 2026-12-06 iOS development startup

The iOS development smoke passed on the release-catalog revision and on the subsequent system-appearance revision. On the latter, both Metro preflight requests returned HTTP 200. Maestro opened the exact OS confirmation, confirmed its dismissal and passed Tipsoo Lake, Hermes, Skia and Worklets. A separate PR release rerun completed the offline first-play and photo verification step but GitHub cancelled the job during cleanup. The earlier complete release matrix remains the recorded release proof. [Development diagnosis](plans/P01-004.md) · [Passing development job](https://github.com/fuadoglu/puzivo/actions/runs/47641046120/job/146055279522) · [Cancelled repeat](https://github.com/fuadoglu/puzivo/actions/runs/47640438522/job/146053353774).

## 2026-12-06 offline performance and Android retest

A loopback build benchmark on Chromium verified 24 offline reloads and measured the initial playable tile and cache readiness at two desktop CPU settings. P14-002 and performance gate G6 still require their reference-device and infrastructure measurements. The Android release rerun passed the corrected replay, real system photo picker, offline crop and solve, and saved starter restoration. P11-001 still needs iOS release evidence. [Benchmark results](reports/verification/2026-12-06-web-starter-benchmark.md) · [Android release](https://github.com/fuadoglu/puzivo/actions/runs/47635792121/job/146038533146).

## 2026-12-06 GitHub evidence audit

The foundation audit can now check declared workflow jobs against GitHub's run ID, job name, head revision, step and outcome. It verified the two Android release references and the recorded iOS replay failure. The task count remains 20 of 59 verified. [Audit record](reports/verification/2026-12-06-checkpoint-audit.md#github-actions-evidence-audit).

## 2026-12-06 player appearance

The player UI follows the system appearance on web and mobile source builds. Shared light and dark palettes passed contrast checks, and the browser tests preserve the saved board when appearance switches offline. The catalog also opens at its heading with keyboard focus after a screen change. P04-002 is in progress pending native and physical acceptance. [Appearance verification](reports/verification/2026-12-06-player-appearance.md).

## 2026-12-06 iOS replay checkpoint

iOS development passed on the iPhone 17 simulator. The release build came up offline and completed Tipsoo Lake. The replay action opened the local photo setup and prevented the remaining picker scenario from running. The replay button now sits in a separate safe-area control and the test waits for the reset board. The correction is on PR #2 and requires native re-verification. [Failure analysis](plans/P11-001.md) · [New release matrix](https://github.com/fuadoglu/puzivo/actions/runs/47635792121).

The catalog branch now runs each native scenario from a fresh installation while keeping one combined job result. The owner cannot pair an iPhone with an Xcode-equipped Mac yet. P03-002 still needs physical iPhone and Android evidence. [Physical test plan](plans/P03-002.md).

## 2026-12-06 player locale review

All 30 candidate locales now cover the current 55-message player surface, including the offline catalog controls. The release bundles still ship English. P04-001 is in progress pending native acceptance and its existing prerequisites. [Locale verification](reports/verification/2026-12-06-locale-draft-expansion.md).

## 2026-12-06 web offline catalog checkpoint

The web starter cache rejects mixed releases and recovers on the next online visit after managed cache eviction. The saved puzzle reopened offline in Chromium and WebKit. This completes the web cache slice of P05-002. The licensed image pack, native storage checks and P03 prerequisites remain open. Twenty of 59 tasks are verified (33.9%). [Web cache evidence](reports/verification/2026-12-06-web-starter-cache.md).

The owner approved the 23-image starter pack and the recorded credits. Chromium, WebKit and the Android release emulator reopened a catalog round offline and restored Tipsoo Lake independently. The latest catalog uses 270 × 405 previews and preserves full-size gameplay images. All 46 image hashes matched web and both native exports. P05-002 is in progress pending the iOS catalog release check and the existing P03 prerequisites. [Pack manifest](assets/starter/pack.json) · [Verification](reports/verification/2026-12-06-offline-starter-pack.md) · [Android acceptance](https://github.com/fuadoglu/puzivo/actions/runs/47634698769/job/146035030300).

## 2026-12-06 native reruns and localization

Local language preference persistence passed the shared store and offline browser checks on the scoped branch. Native first play receives the ordered device languages through Expo. The release test for that branch and the additional reviewed catalogs remain open. The newer native photo fixture and reachable photo entry are being verified on PR #2. [Language preference evidence](reports/verification/2026-12-06-local-language-preference.md) · [P11 native matrix](https://github.com/fuadoglu/puzivo/actions/runs/47631598849).

Twenty of 59 tasks are verified (33.9%). The [50% execution plan](plans/MILESTONE-50.md) tracks the route to 30. P04-001 still needs native runtime evidence and complete catalog coverage. P03-002 still needs the physical iPhone and Android trials. [Physical-device acceptance](reports/verification/2026-12-06-first-play-gestures.md).

Both platforms passed development smoke and repeated the offline release starter and relaunch checks. The latest Android release also passed the real system picker, crop, offline photo solve and return to the saved starter state. P11-001 remains in progress pending the iOS release photo run. [Native evidence](plans/P11-001.md) · [Passing Android job](https://github.com/fuadoglu/puzivo/actions/runs/47631598849/job/146025190611).

## 2026-12-06 local photo checkpoint

Twenty of 59 tasks are verified (33.9%). **P11-001 is in progress.** Local photo selection, cropping, solving and return to the saved starter passed in Chromium and WebKit with zero HTTP requests during the photo mode. Android and iOS system picker scenarios are queued. The UGC and ads gates stay in force. [Local photo verification](reports/verification/2026-12-06-local-photo.md).

## 2026-12-06 autosave checkpoint

Twenty of 59 tasks are verified (33.9%). **P05-001 is verified.** Chromium and SQLite recovered the last committed state after forced interruption. Android and iOS both passed a clean release install, offline first play and relaunch with the newer saved board intact. The physical gesture acceptance remains open. P11-001 local photo play is next. [Autosave verification](reports/verification/2026-12-06-starter-autosave.md).

## 2026-12-06 gesture checkpoint

Nineteen of 59 tasks are verified (32.2%). **P03-002 is implemented and blocked on physical usability acceptance.** Chromium passed the gesture regression tests and both Hermes bundles exported. A small physical iPhone and Android handset are required for the one-handed and accidental-drop check. P01-003 still requires evidence from the owner provider accounts. [Gesture verification](reports/verification/2026-12-06-first-play-gestures.md).

## 2026-12-06 curated catalog checkpoint

Nineteen of 59 tasks are verified (32.2%). **P08-004 is verified.** The curated manifest publishes licensed versions in eligible countries. Archive closes discovery and new ranked starts and retains eligible previous keys and accepted results. The hosted R2 credential, CDN route and quota checks remain release items. [Catalog verification](reports/verification/2026-12-06-curated-publication.md).

## 2026-12-06 30% checkpoint

Eighteen of 59 tasks are verified (30.5%). **P08-001 through P08-003 are verified.** Curated media supports offline resumable batches, private quarantine, bounded normalization, crop preview and six deterministic profiles. The database preserves the original image hash for existing official challenges. [Media verification](reports/verification/2026-12-06-curated-media.md). The [checkpoint audit](reports/verification/2026-12-06-checkpoint-audit.md) records the repeat checks, fixes and outstanding checks.

## 2026-12-06 Control Center checkpoint

Fifteen of 59 tasks are verified (25.4%). **P13-001 is verified.** Five real MFA staff roles exercised the protected Control Center views and the database rejected cross-role access and audit rewrites. P03-002 retains its physical-device evidence requirement. [Verification](reports/verification/2026-12-06-control-center-roles.md).

## 2026-12-06 native verification

Fourteen of 59 tasks are verified (23.7%). **P03-001 is verified.** iPhone 17 and Pixel 6 virtual devices both solved Tipsoo Lake on first launch after a fresh release-configuration install with external networking disabled. Chromium also reopened and solved the cached starter board offline. [Verification report](reports/verification/2026-12-06-native-offline.md).

**P01-004 is verified.** Both development builds compiled and launched on the hosted iPhone 17 simulator and Pixel 6 emulator. Maestro exercised the preview, Router, Hermes, Skia and a native gesture worklet. P01-003 still needs the owner provider account limits and alerts, so G1 remains blocked. G3 still needs physical-device usability and accessibility evidence. [Native verification](reports/verification/2026-12-06-native-offline.md).

## 2026-12-04 P06 checkpoint

Twelve of 59 tasks are verified (20.3%). G0 and G2 are verified. The [task registry](tasks/registry.json) controls task state.

- **P01-002 verified.** GitHub requires the `foundation`, `workspace` and `database` checks on `main`. A deliberate failure was blocked. [CI verification](reports/verification/2026-12-04-p01-ci.md).
- **P06-001 and P06-002 verified.** Fresh and populated upgrade paths, rollback rehearsals and restore passed. The versioned API audit covered 71 operations and 31 JSON request bodies. [Schema verification](reports/verification/2026-12-04-p06-schema-acceptance.md) · [Contract verification](reports/verification/2026-12-04-p06-versioned-api-contract.md).
- **P06-003 and P06-004 verified.** Real Supabase validated concurrent ranked starts and one-award submissions. The authorization matrix verified all exposed projections and RPCs, with 394 assertions on each migration path and matching database snapshots across denied writes. [Transaction verification](reports/verification/2026-12-04-p06-ranked-transactions.md) · [Authorization verification](reports/verification/2026-12-04-p06-authorization-matrix.md).

Hosted photo sharing, ads and ranked activation default to disabled and retain their existing approvals and release criteria. [Owner decision register](docs/operations/OWNER_DECISIONS.md) · [Integration review](https://github.com/fuadoglu/puzivo/pull/2).
