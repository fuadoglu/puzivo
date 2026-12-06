# First-play gesture verification

P03-002 implementation was checked at `5955de8613bee446a0c910804b1861b638af8c57`. AT-UX-002 still requires physical-device usability evidence.

- `pnpm check` passed the workspace checks. The shared coordinate test covers every cell and rejects out-of-bounds positions. Both tap and drag still apply the same engine swap.
- `pnpm build` exported Android and iOS Hermes bundles and the browser builds. `pnpm test:browser` passed six Chromium cases, including keyboard fallback, pointer preview, Escape cancellation and outside drops, hand placement and offline completion. The small-screen touch context used a 320-pixel viewport.
- The updated Maestro first-play fixture covers a clean offline solve, a drag outside without changing the board, a successful in-board drag and the hand and compact controls. This fixture is run in the GitHub native matrix. It does not replace physical-device evidence.
- `adb devices` returned an empty device list. `xcrun devicectl list devices` could not run with only Xcode Command Line Tools selected. No physical test result is recorded.

Self-review covered gesture interruption, off-board coordinates, tap fallback, vertical scroll competition, and selected state. Native per-frame movement stays on the UI runtime. Chromium coverage uses touch emulation and a mouse or keyboard as appropriate. Device performance and accessibility behavior with a screen reader still require physical results. [Acceptance procedure](../../plans/P03-002.md#physical-acceptance-still-required) · [Gesture Handler pan API](https://docs.swmansion.com/react-native-gesture-handler/docs/gestures/use-pan-gesture/) · [Scroll interaction](https://docs.swmansion.com/react-native-gesture-handler/docs/guides/gestures-and-scrollview/).
