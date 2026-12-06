# First-play gesture verification

P03-002 implementation was checked at `5955de8613bee446a0c910804b1861b638af8c57`. AT-UX-002 still requires physical-device usability evidence.

- `pnpm check` passed the workspace checks. The shared coordinate test covers every cell and rejects out-of-bounds positions. Both tap and drag still apply the same engine swap.
- `pnpm build` exported Android and iOS Hermes bundles and the browser builds. `pnpm test:browser` passed six Chromium cases, including keyboard fallback, pointer preview, Escape cancellation and outside drops, hand placement and offline completion. The small-screen touch context used a 320-pixel viewport.
- The updated Maestro first-play fixture covers a clean offline solve, a drag outside without changing the board, a successful in-board drag and the hand and compact controls. This fixture is run in the GitHub native matrix. It does not replace physical-device evidence.
- `adb devices` returned an empty device list. `xcrun devicectl list devices` could not run with only Xcode Command Line Tools selected. No physical test result is recorded.

Self-review covered gesture interruption, off-board coordinates, tap fallback, vertical scroll competition, and selected state. Native per-frame movement stays on the UI runtime. Chromium coverage uses touch emulation and a mouse or keyboard as appropriate. Device performance and accessibility behavior with a screen reader still require physical results. [Acceptance procedure](../../plans/P03-002.md#physical-acceptance-still-required) · [Gesture Handler pan API](https://docs.swmansion.com/react-native-gesture-handler/docs/gestures/use-pan-gesture/) · [Scroll interaction](https://docs.swmansion.com/react-native-gesture-handler/docs/guides/gestures-and-scrollview/).

## Matching the visible and accessible hand labels

On revision `4e8e2791640c9344a223a2a7dfcab93d29a151ff`, axe-core 4.14.1 flagged 16 instances of the same `label-content-name-mismatch` rule across 24 offline browser scans. The audit covered the starter, its preview, the curated gallery, a catalog round, local photo crop and the local photo round. Each ran in Chromium and WebKit in a 320 × 670 touch viewport, in light and dark. The application was a production Vite preview on loopback. The pinned axe-core archive matched its npm SHA-512 integrity, and the scanner was loaded from a temporary directory into the disposable browser contexts. [axe-core source and license](https://github.com/dequelabs/axe-core/tree/v4.14.1) · [Label in Name criterion](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html).

The first change used the full action phrase. The axe scans passed, but two compact-layout Chromium tests revealed viewport scrolling at 320 pixels. The final correction on `ca11df55b444594b4f7720c3832be6ce85f73079` renders the concise destination identically as visible text and accessible name. Native uses the full action as a hint. The 24 repeated scans reported zero violations in the selected WCAG 2.0, 2.1 and 2.2 A and AA rules and zero incomplete checks. `pnpm check` and `pnpm build` exited 0, including iOS and Android Hermes exports. All 15 Chromium tests and 14 portable WebKit tests passed, including the compact LTR and RTL placement checks. The Chromium-only crash fixture covers interrupted IndexedDB writes. Physical hand use and voice interaction still need observed trials. [Native release rerun](https://github.com/fuadoglu/puzivo/actions/runs/47651912833).

Both native release jobs passed on `ca11df55b444594b4f7720c3832be6ce85f73079`. On the iPhone 17 simulator and Android 16 Pixel 6 emulator, the exact visible Left hand button changed to Right hand, compact layout remained available, and a saved starter move survived a restart. The clean separate catalog and local-photo scenarios passed with networking off. This is automated virtual-device evidence. P03-002 still requires unaided use with both hands on named physical devices. [Native release rerun](https://github.com/fuadoglu/puzivo/actions/runs/47651912833) · [Machine evidence](p03-native-hand-labels-2026-12-06.json).

## Draft integration image decode regression

The initial WebKit integration run found the visible offline preview image element with `naturalWidth` still `0`. The earlier assertion sampled its dimensions once. The smoke test now waits for the exact decoded dimensions and checks them again after reopening the completed board offline. All six targeted WebKit trials, all 15 Chromium cases and all 14 portable WebKit cases passed. The browser still verifies a service-worker response on offline navigation and reopening. The app sources, backend features and locked packages match the successful scoped native revision.

## Second finger outside the web board

On the parent revision `4fdd0c04db16425446245ba70d30e908496c5f5d`, a two-finger trial at 320 × 670 showed that the first finger's target stayed highlighted when the second finger landed outside the board. The new test failed on the expected target attribute. The fix at `a5813bbf0fedb37692ab4dd6396e6701dc668b60` observes the second pointer before it reaches its page target. It clears the lifted tile and target, cancels the pending swap and preserves the selected tile. A subsequent single-finger tap still works. The listener is removed when the round unmounts and adds no work to pointer movement or stored progress.

On macOS 27.2.1 arm64 with Node 24.22.2, pnpm 11.27.0 and Playwright 1.65.2, `pnpm check`, `pnpm --filter @puzivo/web... build`, `pnpm test:browser` and `pnpm exec playwright test --browser=webkit --grep-invert 'interrupted IndexedDB write|second touch outside'` exited 0. Chromium passed 17 cases, including the browser's DevTools two-finger input. WebKit passed all 15 portable cases, including Escape cancellation and one-handed layouts. The two Chromium DevTools tests were excluded from WebKit. `node scripts/validate-foundation.mjs --verify-evidence-history --verify-github-evidence` checked 44 revisions and 11 GitHub jobs. All 16 foundation reference tests passed.

Self-review covered extra touches inside and outside the board, pointer capture, click suppression, cleanup and keyboard fallback. Pointer Events defines the first contact of each pointer type as primary for this interaction. The native recognizer was unchanged. The two-finger reproduction has Chromium input evidence. Physical phone use and WebKit two-finger input remain unverified. [W3C Pointer Events Level 3](https://www.w3.org/TR/pointerevents3/#the-primary-pointer).

## A touchscreen contact during a mouse drag

2026-12-07 Asia/Baku. On the preceding production build, a real Chromium mouse drag followed by a touchscreen contact left the drop target visible. The regression exited 1 at the expected `data-target="false"` assertion and saw `true`. The first pointer of each input type can be primary, so the single-pointer interaction now detects any further pointer ID. It clears the visual cues, suppresses pointer clicks from the interrupted gesture, and waits for all involved contacts to release or cancel before accepting a fresh pointer gesture. Window blur clears the interrupted state. Keyboard activation remains available. [W3C Pointer Events primary pointer](https://www.w3.org/TR/pointerevents3/#the-primary-pointer).

On source `2f9ec89bda45341cde5338de2e31b96cb7e81748`, Chromium passed the two-finger outside-board case and the mixed mouse and touch case. The new case keeps a touch present after mouse release, rejects another mouse drag, releases the contact, then accepts the next ordinary click. The original selection and board survive the interruption. Shared swaps, pointer movement and offline storage use their existing code paths. The change adds no packages, network calls or infrastructure cost.

| Command | Observed result |
| --- | --- |
| `pnpm check` | Exit 0, workspace checks passed. |
| `pnpm build` | Exit 0, all nine build tasks succeeded. |
| `pnpm test:browser` | Exit 0, 24 Chromium cases passed. |
| `pnpm exec playwright test --browser=webkit --grep-invert 'interrupted IndexedDB write\|second touch outside\|touch during a mouse drag'` | Exit 0, 21 portable WebKit cases passed. The excluded cases require Chromium DevTools. |
| `node scripts/validate-foundation.mjs --verify-evidence-history --verify-github-evidence` | Exit 0, checked 45 revisions and 13 GitHub jobs including the two new native results. |
| `node --test scripts/foundation.test.mjs` | Exit 0, all 16 reference tests passed. |
| `node scripts/measure-web-starter.mjs` | Exit 0, all 24 loopback offline reloads passed. The precache used 49 files and 7,059,884 bytes. |

Local environment was macOS arm64, Node 24.22.2, pnpm 11.27.0 and Playwright 1.65.2. The browser result does not cover physical one-finger use. The iPhone and Android acceptance trial remains open.

Draft PR #2 head `2a6d5e23d561de21d4a96e63195f144e589e377a` passed Foundation, Workspace and Database. The hosted Workspace passed the Chromium suite, Expo checks and high-severity dependency audit. The database job passed the blueprint, identity and HTTP integration checks. [Hosted verification](https://github.com/fuadoglu/puzivo/actions/runs/47706589636).
