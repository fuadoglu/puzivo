# Player appearance verification

Source revision `7235ab504ada9ccdd23ecc85fa6675dacc5af7f2`. The web and Expo player consume one light and dark palette. The operating system selects the appearance. The established dark palette applies when no preference is available. The native change pins the Expo SDK 58 compatible MIT-licensed SystemUI module at 58.0.7.

| Check | Observed result |
| --- | --- |
| Contrast test | Both palettes passed the named 4.5:1 text and 3:1 interactive boundary pairs. |
| Workspace checks and build | Passed, including Vite and both Hermes exports. The two app build hashes include their palette, catalog sources and all bundled images. |
| Chromium and WebKit | Fifteen and 11 selected cases passed, respectively. Appearance changes kept the board offline. Enlarged Arabic labels wrapped at a 320-pixel viewport with minimum-size controls inside the screen. |
| Expo Doctor and native config | Doctor passed 20 of 20 checks. Config introspection emitted automatic appearance on iOS. |
| Dependency audit | High threshold passed. Two existing moderate advisories remain in the workspace. |

The review at 320 pixels showed that opening the catalog inherited the starter screen's scroll offset and hid the heading. The route transition now resets the scroll position and focuses the new heading. Both browser cases verify the heading is actually in the viewport. The native system switch and physical display and accessibility scenarios still need execution. P04-002 remains in progress. [Machine evidence](p04-player-appearance-2026-12-06.json).

## Android release theme transition

Revision `b43d5dbbdc720bc1cf94727c94fe0cca5b305246` passed on the Android 16 Pixel 6 emulator. The OS theme was changed to light, dark and back to light while the app was offline. The three captured screens each matched 18 of 18 expected background positions. The measured control-surface fractions were 3.16%, 3.91% and 3.16%, above the 0.50% detection threshold. Maestro verified the saved board, preview and relaunch in dark mode. The iOS appearance job is independent and remains open. [Android log](https://github.com/fuadoglu/puzivo/actions/runs/47650262787/job/146084448224) · [Machine evidence](p04-android-appearance-2026-12-06.json).

## iOS release theme transition

The iPhone 17 simulator passed the same release sequence on `b43d5dbbdc720bc1cf94727c94fe0cca5b305246` with external egress blocked. Light, dark and restored light each matched 18 of 18 background samples. Control-surface fractions were 2.23%, 3.06% and 2.23%. Maestro verified the dark preview and both saved cells before and after relaunch. Both release appearance jobs passed. The physical display, localization and accessibility checkpoints remain part of P04-002. [iOS log](https://github.com/fuadoglu/puzivo/actions/runs/47650262787/job/146084448465) · [Machine evidence](p04-ios-appearance-2026-12-06.json).

## Web system contrast

2026-12-07 Asia/Baku. Chromium on the previous build kept the artwork URL in forced colors but computed the seam shadow as `none`. With normal colors the same seam used a two-pixel inset shadow. The new regression initially exited 1 with both the forced-colors and increased-contrast cases reporting no two-tone border. [MDN forced colors](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/forced-colors) · [MDN contrast preference](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-contrast).

Source `98130d935a3def3143995c01137658cc7beb01d3` uses two one-pixel lines from the system palette on existing seams. It underlines pressed controls and distinguishes the double keyboard focus outline, solid selection and dashed drag target. The inset focus outline stays inside the tile. The styles activate only under the matching browser media settings. The photo resource, tile geometry, shared game rules and offline persistence use their existing code paths.

| Command | Observed result |
| --- | --- |
| `pnpm check` | Exit 0, workspace checks passed. |
| `pnpm build` | Exit 0, all nine build tasks succeeded. |
| `pnpm test:browser` | Exit 0, 23 Chromium cases passed. |
| `pnpm exec playwright test --browser=webkit --grep-invert 'interrupted IndexedDB write\|second touch outside'` | Exit 0, 21 WebKit cases passed. The two excluded cases use Chromium DevTools. |
| `node scripts/validate-foundation.mjs --verify-evidence-history --verify-github-evidence` | Exit 0, checked 44 source revisions and 11 GitHub jobs. |
| `node --test scripts/foundation.test.mjs` | Exit 0, all 16 reference tests passed. |
| `node scripts/measure-web-starter.mjs` | Exit 0, 24 loopback offline reloads passed. The precache used 49 files and 7,059,424 bytes, within the 64-file and 12 MiB limits. |

The work used macOS 27.2.1 arm64, Node 24.22.2, pnpm 11.27.0 and Playwright 1.65.2. The regression checks light and dark system palettes offline, then exercises both a keyboard swap and a drag swap under each contrast mode. An exploratory production-preview run sampled two adjacent seam pixels and the neighboring artwork at 400 × 680. Chromium and WebKit returned the expected two different system colors in all eight browser, palette and contrast combinations while the sampled artwork remained visible. The CSS adds no dependencies, network calls or hosted cost. Physical iPhone and Android accessibility checks and P03-002 acceptance remain open. [Accessibility plan](../../plans/P03-005.md#web-system-contrast).

Draft PR #2 head `fd90c369a6643524cd8c158088e236407fe599f3` passed Foundation, Workspace and Database. The hosted Chromium suite passed all 23 cases. The high-severity audit command exited successfully and reported two moderate findings. The database job ran the blueprint, identity and HTTP integration checks. The native job results are reported separately. [Required GitHub checks](https://github.com/fuadoglu/puzivo/actions/runs/47705619178) · [Native matrix](https://github.com/fuadoglu/puzivo/actions/runs/47705619170).
