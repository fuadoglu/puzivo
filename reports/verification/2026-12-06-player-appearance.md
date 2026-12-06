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
