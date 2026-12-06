# Audit of the 30% checkpoint

Audited integration commit `0b0b97a1d2a142c18a6d5636580e7935ee03f51a`. Follow-up fixes are in `cc1b5e23c567e86c34452ebcc95f9fd6fcee5c71`. The registry still records **18/59 verified tasks (30.5%)**. All 18 linked acceptance tests are verified and all 28 distinct evidence revisions for these items are ancestors of the integration commit. Release gates G0 and G2 are verified. G1 remains blocked by P01-003 provider controls. G3–G8 need their own outstanding verification.

## Results

| Area | Evidence |
| --- | --- |
| Workspace | Pinned install, formatting, lint, generated API types, typecheck and automated tests exited 0. The audited fix passed 14 foundation tests and seven media tests. |
| Engine and web | The production engine passed the 100,000-case seeded property suite. All 24 standalone Hermes vectors passed and all five browser scenarios passed, including offline first play. iOS and Android JavaScript exports built successfully. |
| PostgreSQL | The blueprint check and the disposable Supabase 17.11 database suite exited 0. Fresh migration, populated upgrade, rollback and restore completed. There were 843 passing pgTAP assertions across the database suite, including the disabled UGC and ads flags. |
| HTTP and authorization | Fresh disposable Supabase Auth and PostgREST integration exited 0. Private sharing and leagues, moderator and staff access, advertiser TOTP, ranked concurrent replay handling and unchanged state after denied writes were checked. |
| Native | All four native jobs passed on integration commit `6f8dbb6`, covering development smoke and clean offline first play on each platform. The application source, shared game and first-play packages and native harness match that revision. Both Android jobs also completed successfully on the 30% commit. The iOS repeats on that commit were superseded by a newer PR revision. [Passing native run](https://github.com/fuadoglu/puzivo/actions/runs/47575248063) · [30% re-run](https://github.com/fuadoglu/puzivo/actions/runs/47600737473). |
| Secret detection | Upstream Gitleaks 8.30.1 with its release checksum verified reported no matching secrets across 74 commits reachable from the local refs. |
| Dependency audit | Current audit output reported two moderate advisories and zero high or critical advisories. The high-severity threshold exited 0. The advisories affect Expo Fingerprint's pinned minimatch 10.2.6. The current fingerprint release still requests the 10.x range. The two affected advisories require a later major, so this audit leaves the Expo dependency pinned pending compatibility verification. [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) · [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4). |

The first post-audit Android release job stopped during Gradle plugin resolution, before app compilation. The pinned Foojay marker subsequently returned HTTP 200 from the Gradle Plugin Portal. Android CI now retries once with refreshed dependency metadata only for the observed marker error. The same toolchain and full offline flow are required. [Failed job](https://github.com/fuadoglu/puzivo/actions/runs/47602349330/job/145933198751) · [Pinned Gradle plugin](https://plugins.gradle.org/plugin/org.gradle.toolchains.foojay-resolver-convention/1.0.0).

## Corrections and current scope

- Six requirement records had stale statuses despite their verified task and acceptance evidence. Synchronized them and added a regression test that detects the same discrepancy.
- The local media CLI now checks rights immediately before decoding and again after successful processing. An expired queue entry is rejected.
- The media CLI now stages a complete, flushed preview or bundle beside the intended output and links it into place atomically. In a three-way concurrent preparation, exactly one command created the output. Existing files stayed intact.
- Updated owner and milestone notes to reflect the completed virtual-device work and the current provider blocker.

A loopback-only routing probe enumerated the 75 OpenAPI operations. Forty-four registered handlers and 31 contracted paths or methods await implementation. This probes dispatch and does not establish feature acceptance. Among the remaining routes are account deletion/export, rankings, CDN publication and Control Center mutations. The staff RBAC task covers its server-side scope. Full Control Center screens remain P13-002.

This was a repository self-review. Physical-device G3 checks and owner-side provider, cost, policy, signing and release approvals remain open. The next dependency-ready catalog task is P08-004.

[Integration PR](https://github.com/fuadoglu/puzivo/pull/2) · [Baseline integration CI](https://github.com/fuadoglu/puzivo/actions/runs/47600737484).

## Offline pack and locale regression

2026-12-06 on the approved starter pack and locale development line. `bash scripts/check-read-integration.sh` exited 0 against fresh disposable Supabase Auth, PostgREST and PostgreSQL. The API checked the public and private reads, private sharing, leagues, advertising, ranked transactions, moderation, staff and curated publication. UGC and ad eligibility stayed disabled by default. Denied writes left stored state unchanged.

`bash scripts/check-database.sh identity` exited 0. Fresh and populated upgrade schemas matched. Rollback rehearsal and disposable logical backup and restore passed. The concurrent ad budget test rejected the second reservation and found no orphaned row. The local runs made no calls to the hosted PUZIVO services.

## GitHub Actions evidence audit

2026-12-06. `node scripts/validate-foundation.mjs --verify-evidence-history --verify-github-evidence` exited 0. It checked 40 Git revisions and authenticated the stated run, job, head revision, step and conclusion for three GitHub Actions references. Two were successful Android release jobs. The third was the iOS replay failure, recorded separately from the photo picker acceptance that had yet to run.

All 16 foundation tests passed. The audit regression rejects a different workflow run, job, head revision, step or result. It also rejects metadata that is missing, incomplete or ambiguous. This read-only audit checks GitHub's execution metadata. The logs and artifacts still establish the scope of the test assertions.

## Published development branch regression

2026-12-06 on `e43f0d99294c09acc85757d08a72773a448e23ca`. `pnpm check` and `pnpm build` exited 0. The full Chromium suite passed all 15 cases. WebKit passed 14 cases selected with `--grep-invert 'interrupted IndexedDB write'` because the crash-injection test depends on Chromium DevTools. The log exposed three browser-neutral test names that incorrectly said Chromium during WebKit execution. The titles now let the Playwright runner identify each browser. The three renamed cases passed again in both browsers. [Published development revision](https://github.com/fuadoglu/puzivo/tree/e43f0d99294c09acc85757d08a72773a448e23ca).

## Required Foundation evidence enforcement

2026-12-06. GitHub Foundation ran source ancestry and workflow metadata verification with the automatic read-only token. The published development revision `d4e7594060e1bd6c38ad99efcaf95cfe7127acd1` passed Foundation, Workspace and Database. Foundation reported 42 source revisions, seven jobs and all 16 reference tests. Draft PR #2 revision `85a4b89de9bb96bfdbd847da80a26cddd6d36cba` also passed Foundation, which checked 34 source revisions and three GitHub jobs. [Complete development workflow](https://github.com/fuadoglu/puzivo/actions/runs/47650818995) · [Draft PR Foundation job](https://github.com/fuadoglu/puzivo/actions/runs/47651057788/job/146086965977).

In a disposable `git archive` of the draft PR revision, `node scripts/validate-foundation.mjs --verify-github-evidence` accepted the three real job references. Replacing the iOS job ID with the Android job ID from the same successful run made it exit nonzero. It identified the mismatch and the missing required iOS check for both task P11-001 and acceptance AT-PRIVATE-001. The probe used the disposable archive and read-only GitHub requests. Review the detailed job logs to establish which scenarios ran.

The merged draft head `08430a89168fb35e896f7dd5bfa10fbe4d4446bd` passed Foundation, Workspace and Database. The required Foundation job verified 44 source revisions, 11 GitHub job references and 16 reference tests. The pushed registry has 21 of 59 tasks verified. The scoped native appearance and hand-label jobs passed and the merged-head native matrix is in progress. [Integrated workflow](https://github.com/fuadoglu/puzivo/actions/runs/47692165240) · [Integrated native matrix](https://github.com/fuadoglu/puzivo/actions/runs/47692165244).

## Draft browser fixes and database regression

2026-12-06. Draft PR #2 head `c4b48c3efab2396bc28925aead72acd4eac049c4` passed the hosted Foundation, Workspace and Database jobs. Those checks are separate from the native matrix queued for the same revision. [Required GitHub checks](https://github.com/fuadoglu/puzivo/actions/runs/47693280207) · [Native matrix](https://github.com/fuadoglu/puzivo/actions/runs/47693280215).

The local rerun at `4e669fc86bf682f22491c15c6f10fdd98187232e` passed `bash scripts/check-database.sh identity` and `bash scripts/check-read-integration.sh` on Docker 29.5.2 with the pinned Supabase images and PostgreSQL 17.11. The first command reported 871 passing TAP assertions with no failed assertions, including fresh and populated upgrade, rollback, restore, ad concurrency and default-disabled feature checks. The second passed the private sharing, private league, MFA advertiser, ranked, identity, moderation, staff and catalog authorization boundaries against real disposable Auth and PostgREST. Denied writes left stored state unchanged. Private sharing defaulted off, and disabled ad delivery returned no fill. The local fixtures were isolated from hosted services. [Storage verification](2026-12-06-first-play-completion-storage.md) · [Gesture verification](2026-12-06-first-play-gestures.md#second-finger-outside-the-web-board).

Android development and release passed on the integrated source `08430a89168fb35e896f7dd5bfa10fbe4d4446bd`. Development compiled and showed Tipsoo Lake, Hermes, Skia and the native worklet. Release passed all three clean offline scenarios for first play, catalog recovery and the system photo crop and solve. A Maestro background transport message appeared during photo teardown after the flow assertions completed. The photo suite and job both passed. The newer draft-head jobs continue separately. [Android development](https://github.com/fuadoglu/puzivo/actions/runs/47692165244/job/146216887246) · [Android release](https://github.com/fuadoglu/puzivo/actions/runs/47692165244/job/146216887263).

## Release launch diagnostics

2026-12-07 Asia/Baku. The integrated `08430a8` iOS development job succeeded on iPhone 17 Simulator, iOS 26.4.1. Metro HEAD and GET both returned HTTP 200, then Maestro verified Tipsoo Lake, Hermes, Skia and the worklet. The newer `c4b48c3` Android development job compiled and passed those same feature assertions. Its release job compiled the APK and confirmed networking was off. The first-play flow stopped at Launch app before the first UI assertion. The independent pack and local-photo flows both passed. The job correctly remained failed. Its upload found no matching diagnostic files, so the launch failure's cause is unverified. [iOS development](https://github.com/fuadoglu/puzivo/actions/runs/47692165244/job/146216887207) · [Newer Android development](https://github.com/fuadoglu/puzivo/actions/runs/47693280215/job/146220419258) · [Newer Android release](https://github.com/fuadoglu/puzivo/actions/runs/47693280215/job/146220419538).

At `1e1fcb4375fb047211c8ae7f47f0d312cc59b5b8`, the harness directs Maestro's debug output to each existing suite folder and preserves its console output there even if Maestro exits before writing any artifact. The failure upload includes the pinned `commands.json` and `manifest.json` alongside screenshots and those logs. Pinned Maestro 2.12.1 matched the existing SHA-256 and confirmed both flags. A deliberate missing-device invocation returned 1 and preserved the console message. A local shell test double exited 37 for first play, ran the later suites and kept the combined status failed. `bash -n`, actionlint 1.7.12, `git diff --check`, the foundation validator and all 16 foundation tests passed. The hosted Android rerun started on the scoped revision. [Maestro artifact documentation](https://docs.maestro.dev/maestro-flows/workspace-management/test-reports-and-artifacts) · [Hosted rerun](https://github.com/fuadoglu/puzivo/actions/runs/47696755654).

The scoped Android job succeeded on `1e1fcb4`. It compiled the APK, verified the bundled JavaScript and confirmed no default network. All three independently installed scenarios passed, including the first solve and replay, catalog recovery, and local gallery crop and solve. The app, assets and pinned dependencies match draft `c4b48c3`. The earlier launch failure did not recur. The failure-only artifact uploader was skipped in the successful job. Its console capture has local negative evidence and has not yet been observed in a failed hosted rerun. [Passing Android release job](https://github.com/fuadoglu/puzivo/actions/runs/47696755654/job/146231378484).

The `08430a8` integrated native matrix finished with all four jobs passing. Its iOS release runner blocked a previously reachable external HTTPS endpoint. Tipsoo Lake, saved catalog recovery and real system gallery crop and solve each passed on a clean iPhone 17 simulator install. The subsequent iOS development job on `c4b48c3` also passed the Metro, Tipsoo Lake, Hermes, Skia and worklet checks. The iOS release job on that newer revision remains separate. [Integrated iOS release](https://github.com/fuadoglu/puzivo/actions/runs/47692165244/job/146216887044) · [Newer iOS development](https://github.com/fuadoglu/puzivo/actions/runs/47693280215/job/146220419531) · [Newer iOS release](https://github.com/fuadoglu/puzivo/actions/runs/47693280215/job/146220419437).
