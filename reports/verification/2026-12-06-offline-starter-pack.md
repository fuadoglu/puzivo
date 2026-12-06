# Approved offline starter pack verification

Source revision `880644917cb8b21ae0b19f12d27b11b8a9cb8029`. The owner approved 23 portraits and their recorded attribution on 2026-12-06. The first puzzle still opens Tipsoo Lake. The additional portraits use a local 2 × 3 puzzle and an immutable progress slot per image hash. The web infers the current puzzle from the URL. Native records the active catalog entry locally for relaunch. No catalog request is sent to an API. [Pack manifest](../../assets/starter/pack.json) · [Owner review record](2026-12-06-starter-candidate-review.md).

| Check | Result |
| --- | --- |
| Foundation evidence history check and reference suite | Passed with 33 existing evidence revisions and 15 reference cases before this report was registered. |
| `pnpm check` | Passed. The SQLite catalog test verified initial creation, same-revision retry rejection, key isolation and preservation of the pre-existing Tipsoo snapshot. |
| Production Vite and Expo exports | Passed. All 23 packed photo digests match web, Android and iOS output. The web precache contains 26 files and 6,555,026 decoded bytes. |
| `pnpm test:browser` | All 14 Chromium cases passed. |
| Portable Chromium suite repeated on WebKit | All 10 selected cases passed. The separate renderer-crash fixture relies on Chromium CDP. |
| Native release catalog smoke | Pending execution. Both mobile release exports already include the exact image bytes. |

The first Chromium catalog test checked Tipsoo before its asynchronous IndexedDB load completed. The assertion now waits for the exact previously committed board. The portable tests opened The Narrows offline, decoded the actual photograph, verified its attribution, saved a move and reopened the exact current board. The storage tests exercised a partial deployment, rollback and explicit removal of the public cache while game data remained in the separate store.

Native acceptance needs the new Maestro scenario on fresh release installations. Physical P03 acceptance and real device storage pressure and rendering measurements remain open. P05-002 stays in progress.
