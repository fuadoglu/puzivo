# First-play completion when progress storage is unavailable

2026-12-06. Verified source `4bfc5e44906376461bc1cac442512536bfe0d3ff` on macOS 27.2.1 arm64 with Node 24.22.2, pnpm 11.27.0 and Playwright 1.65.2. This check covers the persistence boundary in PUZ-UX-003 and the existing offline play behavior in PUZ-OFF-001. The full AT-UX-003 requires the gesture milestone and the remaining voluntary actions. [P03-003 plan](../../plans/P03-003.md) · [ADR 0022](../../docs/adr/0022-autosave-before-completion.md).

The new Chromium scenario failed on the earlier app. It opened the built app, denied only the starter IndexedDB open, waited for service worker control and solved the puzzle with networking off. The warning and decoded 960-pixel image were present, then the test found one ordinary completion announcement where it expected zero. The corrected web and native renderers now derive that announcement from the same session state. The intact image, warning and opt-in replay still work. The intentionally session-only personal photo keeps its ordinary completion feedback.

| Command | Exit and observed result |
| --- | --- |
| `pnpm --filter @puzivo/first-play test` | 0, all 10 passed. Disposable SQLite withheld the solved state through a pending and rejected final write and reopened the committed retry. |
| `pnpm check` | 0, workspace format, OpenAPI, typing and tests passed. Biome emitted one existing style suggestion in `apps/mobile/local-photo-image.ts`. |
| `pnpm build` | 0, the production web build and both iOS and Android Hermes exports completed. |
| `pnpm test:browser` | 0, all 16 Chromium cases passed, including unavailable storage, intentional local photo play and interrupted IndexedDB recovery. |
| `pnpm exec playwright test --browser=webkit --grep-invert 'interrupted IndexedDB write'` | 0, all 15 WebKit cases passed. The omitted case uses Chromium DevTools to interrupt a transaction. |
| `node scripts/validate-foundation.mjs --verify-evidence-history --verify-github-evidence` | 0, 44 evidence revisions and 11 GitHub jobs checked. |
| `node --test scripts/foundation.test.mjs` | 0, all 16 passed. |

Self-review checked the previous committed board during a write, rejected final writes, a restored solve, session-only photo play and replay with unavailable storage. The change derives the view from existing state and adds no network calls, stored records or dependencies. The shared session test injects a rejected storage open. Rendering on a native device with unavailable SQLite remains unverified. The physical-device acceptance and the UGC and ads gates remain in force.
