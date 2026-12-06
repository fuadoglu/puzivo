# Web puzzle title reflow at 200% text size

2026-12-07 Asia/Baku. On draft source `c4b48c3efab2396bc28925aead72acd4eac049c4`, Chromium opened Little Hunters Beach Cobblestones offline at 200% root text size in a 320 × 568 touch viewport. The document scrolled to 321 pixels with the long title in both left-to-right and right-to-left layouts. Both new test cases failed before the fix.

Source `d3a479dfcbff966cbf804d2caffbbdc49c7d6d4c` lets the title wrap when a word cannot fit in the available line. The heading stayed at 48 pixels, within its section. The document measured 320 pixels. In both layout directions the compact starter grid retained its left-to-right coordinates, at least 48-pixel tiles, working selection and return to the catalog. This test applies 200% root text size through browser CSS and sets the writing direction independently of the shipped English catalog. [Accessibility plan](../../plans/P03-005.md) · [W3C Resize Text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html) · [W3C Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html).

| Command | Observed result |
| --- | --- |
| `pnpm check` | Exit 0, workspace formatting, lint, type checks and tests passed. |
| `pnpm build` | Exit 0, web build and iOS and Android Hermes exports completed. |
| `pnpm test:browser` | Exit 0, 19 Chromium cases passed. |
| `pnpm exec playwright test --browser=webkit --grep-invert 'interrupted IndexedDB write\|second touch outside'` | Exit 0, 17 WebKit cases passed. The two excluded cases use Chromium DevTools. |
| `node scripts/validate-foundation.mjs --verify-evidence-history --verify-github-evidence` | Exit 0, verified 44 revisions and 11 GitHub jobs. |
| `node --test scripts/foundation.test.mjs` | Exit 0, all 16 passed. |
| `node scripts/measure-web-starter.mjs` | Exit 0, all 24 offline reloads passed on loopback. The worker kept 49 files and 7,058,496 decoded bytes within the 64-file and 12 MiB limits. |

The browser checks ran on macOS arm64 with Node 24.22.2, pnpm 11.27.0 and Playwright 1.65.2. On Chromium 159.0.8154.6, the 12 loopback samples at each CPU setting reached an enabled tile at p75 81 ms at 1× and 248 ms at 4× slower. The corresponding offline reload p75 values were 26 ms and 91 ms. The CSS fix adds no storage operation or network call. Self-review checked long words, retained title size, keyboard and touch regression, layout direction and offline routing. The tested layout covers the curated 2 × 3 grid. Native OS text scaling, screen-reader and physical device acceptance remain open.

On integrated draft source `da88672e2b2876ab65708eb029078d6b91c2bd40` the same production build passed an exploratory Playwright audit of all 23 approved catalog titles. A local Vite preview served the worker, then the browser context went offline. For each catalog ID, the script required a service-worker response for a fresh navigation and an enabled first tile. At 320 × 568 it measured document width and the title's text rectangles in both directions at 16, 20, 24, 28 and 32 pixels of root text size. No title exceeded its section and no document became wider than 320 pixels in 230 layouts per engine. The Node ESM audit exited 0 in Chromium 159.0.8154.6 and WebKit 27.2.
