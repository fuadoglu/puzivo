# Local photo verification

Browser and shared logic were tested on `6830dcb72cb14fe8072cca807e07fa1c79aaf6e7`. P11-001 is in progress while the native picker test runs.

- Chromium passed all nine smoke tests. During the local round, a synthetic PNG was selected, cropped to a known pixel, converted to a blob, solved with the network available, then opened again offline. Both runs emitted zero HTTP requests from the photo path. Returning to the starter preserved its saved permutation. An oversized PNG header was rejected before decoding.
- WebKit passed the same two photo cases. A separate request for the bundled Tipsoo Lake image can occur after returning to the starter. The test checks the exact public asset URL and requires an empty GET. No request was emitted during the private photo round.
- The shared engine tests verified bounded dimensions and exact portrait crop geometry. Both native Hermes exports passed, Expo Doctor passed all 20 checks, and the pinned image modules are MIT licensed. The dependency audit reported two moderate findings and exited successfully at the high threshold.
- The native fixture seeds a synthetic local PNG on disposable devices, opens each platform's photo picker, adjusts the crop, solves the photo without external access, and returns to the untouched starter. The reported native outcomes remain pending.

The app sends no photo, filename, crop data or score through an API. The native image remains in the app cache and normal exit removes the copies referenced by the round. An interrupted process can leave OS-managed cache files. The physical accessibility and screen-reader tests remain separate. [Local media decision](../../docs/adr/0023-local-photo-round.md) · [Expo ImagePicker](https://docs.expo.dev/versions/v58.0.0/sdk/imagepicker/) · [Maestro gallery recipe](https://docs.maestro.dev/examples/recipes/choose-images-from-the-gallery).
