# Local language preference verification

Source revision `c5c4ba94a9b136fd5a95cbfe17d34a1eb1535cd3`. Tested on macOS arm64 with the pinned Node, pnpm and Expo SDK 58.

- Frozen installation, `pnpm check`, Expo Doctor, `pnpm build`, and the evidence history audit passed. Expo Doctor passed 20 checks. The Android and iOS Hermes bundles exported. The web JavaScript measured 76.78 kB gzip, up from 75.80 kB before the preference slice. Expo Localization 58.0.5 is the SDK 58 bundled range's pinned MIT version. Its rtl-detect 1.1.2 dependency is BSD-3-Clause. The high-severity audit exited zero and retained two moderate findings.
- Thirteen localization tests passed. A real temporary file verified durable writes across newly created stores and removal on reset. Tests also checked delayed reads and writes, write failure, unsupported stored tags, an unavailable store and the precedence of the region hint.
- Chromium passed 12 smoke cases and WebKit passed eight applicable cases. Each browser tested the production build with a Turkish browser preference and an Azerbaijani stored preference on offline reload. The draft remained inactive, the page language stayed English and puzzle controls remained usable. The Chromium-only renderer crash case passed in Chromium.
- Native reads ordered device locales through Expo and stores one value in its SQLite key-value store. Web uses browser storage. Heading and board providers update in place. The only region input is the device's native locale hint. There is no new telemetry, identity request, ad request or write to ranking geography.

Native runtime execution of this separate locale branch remains pending. Manual selection UI appears after approval of a second catalog, and current draft translations remain unavailable to the player. The complete 30-catalog and physical usability acceptance is still open. [Locale policy](../../docs/adr/0024-local-language-preference.md).

The combined candidate `70ff79f6188be5db795b5bd1ccb4f8accdb761f4` includes the reachable native photo action and the local language preference. `pnpm check`, `pnpm build`, 12 Chromium cases, eight WebKit cases, and the evidence history audit passed. The candidate was pushed separately while the picker job continued on the draft PR revision.
