# Native offline catalog when automatic resume storage fails

Date 2026-12-07 Asia/Baku. Source `481ffa1263f205e56245f5482c499531d0b5c049` removes a navigation failure in P05-002. Previously, both opening a bundled catalog puzzle and returning to Tipsoo Lake depended on a successful write to the automatic-resume marker. A rejected operation left the player on the old screen.

The mobile routes now apply the requested navigation even after a marker write or removal fails. A separate notice explains that automatic resume is unavailable. Normal startup still uses the existing, version-bound marker. A player's route choice, preview or board input takes priority over a pending startup restore. Restoration is consumed once per process, so a stale marker cannot immediately undo a return to the starter. If persistent storage is unavailable and the app is fully restarted, the last successfully saved marker can still be restored. Individual board revisions use their existing separate transactional store. The change adds no network call, storage migration or third-party dependency. The new message ships in English and has a draft translation in each of the 29 candidate catalogs. [Offline catalog plan](../../plans/P05-002.md) · [Expo key-value storage](https://docs.expo.dev/versions/latest/sdk/sqlite/#key-value-storage).

| Check | Result |
| --- | --- |
| `pnpm --filter @puzivo/mobile test` | Exit 0, six marker tests passed. These cover launch restore, a late read, remount, failed read/write/removal, overlapping changes and recovery from a read-only SQLite marker database. |
| `pnpm check` | Exit 0, workspace validation passed, including localization key and parameter coverage. |
| `pnpm build` | Exit 0, both Hermes bundles and the web builds exported. |
| `node scripts/validate-foundation.mjs --verify-evidence-history --verify-github-evidence` | Exit 0, 44 source revisions and 11 GitHub jobs checked. |
| `node --test scripts/foundation.test.mjs` | Exit 0, all 16 reference tests passed. |
| `pnpm test:browser` | Exit 0, 19 Chromium cases passed. |
| First portable WebKit regression run | 16 passed and the existing cold offline reopen test failed with a service-worker `Load failed` error. The web worker is unchanged by this native fix. The web failure is being investigated separately. |

The local run used macOS arm64 with Node 24.22.2 and pnpm 11.27.0. The Node-only mobile test emits a module-detection warning while reading the TypeScript helper. The SQLite fixture uses Node's SQLite runtime and exercises real rejected writes and removals at the marker boundary through the test adapter. A separate test injects a rejected read. The hosted job checks clean native installs and the standard catalog restore. It does not inject marker failures on the devices. Full physical storage-pressure and P03-002 acceptance remain open. [Targeted iOS and Android releases](https://github.com/fuadoglu/puzivo/actions/runs/47701565654).

## Browser restart regression

The four-repeat WebKit run on the unchanged worker produced 66 passing cases and two failures in the existing test that closes the last page of a temporary context before reopening offline. The reported error was `FetchEvent.respondWith received an error: TypeError: Load failed` at the first offline navigation. Two follow-up diagnostic runs of 170 cases each passed, so neither captured the failing cache state. The temporary instrumentation was removed. The cause of the intermittent temporary-context failure remains open.

On `cb6dfa9abf7b700cb1e21b9e5d9f2696724f8cf7`, a new regression test uses a disposable persistent browser profile. It saves a legal swap, closes the browser process and reopens the same profile offline. It requires the navigation to come from the service worker and the board to match the saved permutation. Six exploratory WebKit process restarts passed. The complete local suites subsequently passed 20 Chromium cases and 18 portable WebKit cases, with the existing temporary-context case still enabled. The commands were `pnpm test:browser` and `pnpm exec playwright test --browser=webkit --grep-invert 'interrupted IndexedDB write|second touch outside'`. `pnpm check:expo` also passed all 20 checks. [Hosted Foundation retest](https://github.com/fuadoglu/puzivo/actions/runs/47702546941).

All three hosted checks passed on `cb6dfa9`. Workspace passed the 20-case Linux Chromium suite and the dependency audit. Database passed the disposable database and HTTP integration checks. On the preceding draft head `e609835`, both Android jobs passed, including three clean installs with the emulator reporting no default network and passing first play, catalog resume and local-photo suites. The targeted native jobs for the new marker code run separately. [Passing Foundation, Workspace and Database](https://github.com/fuadoglu/puzivo/actions/runs/47702546941) · [Preceding draft Android release](https://github.com/fuadoglu/puzivo/actions/runs/47700536946/job/146243331132).

## Targeted Android release

On `481ffa1`, the hosted Android release compiled and confirmed no default network before testing. All three clean-install suites passed. The catalog suite swapped a tile, relaunched into the same curated puzzle, recovered the swap, and returned to the existing Tipsoo Lake board. First play, replay and local-photo play passed separately. The targeted iOS release remains in progress. The Android suite used healthy device storage. The read-only fault evidence is from the separate Node SQLite test, and physical storage pressure remains an acceptance requirement. [Android release job](https://github.com/fuadoglu/puzivo/actions/runs/47701565654/job/146246563272).

Draft PR #2 was fast-forwarded to `6f242a3efee65843cfa0a4be27119eaddcfbb1d1`. The exact draft source passed Foundation, Workspace and Database. The verification audit still covered 44 recorded revisions and 11 GitHub jobs. The registry remains at 21 of 59 verified, with P03-002 requiring physical-device evidence and P01-003 requiring provider-account limits and alerts. [Passing draft checks](https://github.com/fuadoglu/puzivo/actions/runs/47703893015).
