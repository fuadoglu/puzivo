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

## Android release catalog

GitHub job 146035030300 passed on `3e4ce60e72e4566b2e4dd91b451d146fb8c06208` with a clean installation and no active default network. Maestro opened Little Hunters Beach Cobblestones, showed its preview, swapped the top two cells, stopped and relaunched the app, and verified both saved cells. Returning to Tipsoo Lake restored its prior top row. [Job evidence](https://github.com/fuadoglu/puzivo/actions/runs/47634698769/job/146035030300).

## Smaller gallery previews

Source revision `1e8f5067e710ad9d109cfb3b3152eeca96d151bc`. Derivation used the reviewed portraits and the pinned curated profile's 270 × 405 WebP settings. Twenty-two preview hashes matched the earlier media pipeline outputs byte for byte. The Tipsoo image also produced a valid preview. Gallery previews add 496,934 compressed bytes. The web precache contains 49 files totaling 7,057,122 decoded HTTP bytes and stays within the 64-file, 12 MiB limits. All 46 image hashes matched the web manifest and both Expo exports.

Fourteen Chromium cases and ten WebKit cases passed. The browser catalog test decoded a 270-pixel preview while offline and decoded the 1080-pixel master after selecting the puzzle. Each new WebP preview has one sixteenth of the pixel count of its master. Physical memory use and the iOS catalog runtime remain to be measured.

## Independent Android release scenarios

On `f7ce9b32306e3cf94d25754197439b5d62c3913f`, the Android release job passed all three offline scenarios. The original starter, smaller-preview catalog and system photo picker each started with a fresh installation of the same APK. The catalog restored its previous board after relaunch and returned to the saved starter. The photo scenario selected a byte-verified gallery fixture, adjusted its crop, completed the puzzle and returned to the saved starter. The focused manual iOS development run selected one CI job and is still running. [Android job](https://github.com/fuadoglu/puzivo/actions/runs/47636379573/job/146040411556) · [iOS development retest](https://github.com/fuadoglu/puzivo/actions/runs/47638219226).

The earlier iOS catalog revision `3e4ce60e72e4566b2e4dd91b451d146fb8c06208` built, blocked external egress and completed Tipsoo Lake. It then reproduced the replay routing failure shown on the earlier photo branch. The screenshot showed the local photo setup after the text-only replay tap, and the old combined script exited before opening the catalog. The catalog integration run on `f7ce9b32306e3cf94d25754197439b5d62c3913f` includes the independent catalog scenario and the corrected replay. [Earlier iOS job](https://github.com/fuadoglu/puzivo/actions/runs/47634698769/job/146035030259) · [Catalog integration retry](https://github.com/fuadoglu/puzivo/actions/runs/47636379573/job/146040411214).

## iOS release catalog

The iPhone 17 Simulator job on `f7ce9b32306e3cf94d25754197439b5d62c3913f` passed the independent clean-install catalog scenario with external egress blocked. It made a Tipsoo move, opened Little Hunters Beach Cobblestones from the smaller-preview gallery, confirmed the image preview, swapped the top two cells, restarted the app and found both saved catalog cells. It then returned to the same two saved starter cells. The separate first-play and local system photo picker scenarios also passed. The four-job native matrix, including both development jobs, passed. The required P03 physical evidence and storage measurements remain open. [iOS release job](https://github.com/fuadoglu/puzivo/actions/runs/47636379573/job/146040411214) · [iOS machine evidence](p05-catalog-ios-2026-12-06.json).
