# Arabic and Chinese player catalog drafts

Source revision `2bee9b6e80ac1391870cb59cd0249774a3b2c2f0`. Added Arabic, Simplified Chinese and Traditional Chinese drafts for the 55 existing player controls, accessibility labels and status messages. Counting English and the Azerbaijani and Turkish drafts, six of the 30 candidates now cover this player surface.

All 14 localization tests passed on macOS 27.2.1. Tests checked named placeholders, the Arabic direction, separate Chinese script tags and region fallback. English remains the shipped locale when any of the five drafts is requested. The workspace checks and normal builds passed. An additional Expo JavaScript-only inspection export let us check both mobile targets for absent draft strings. The Vite production script passed the same string inspection.

Speaker review, plural handling and physical display acceptance remain open. The drafted player interface covers the controls around curated images. Photo titles, alt text and rights credits retain their source entries. P04-001 is in progress and AT-L10N-001 remains unverified. [Machine evidence](p04-locale-draft-expansion-2026-12-06.json).
