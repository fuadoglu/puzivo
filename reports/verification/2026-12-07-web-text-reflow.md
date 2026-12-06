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

## Linux header follow-up

The hosted Ubuntu Workspace job on `da88672` passed the title bounds check but reported document widths of 328 and 329 pixels. The Playwright 1.65.2 Noble ARM64 image reproduced those exact Chromium widths after installing `fonts-dejavu-core` 2.37-8 and `fonts-ubuntu` 0.869+git20240321-0ubuntu1. Fontconfig selected DejaVu Sans. The wider wordmark and Relax label exceeded the banner's available width. WebKit in the same container also reported 329 pixels. [Hosted Workspace failure](https://github.com/fuadoglu/puzivo/actions/runs/47699454721/job/146240008953) · [Playwright Docker setup](https://playwright.dev/docs/docker).

Source `d9f53d963b8759d54a536c9c639e27fe31784aa4` lets the banner wrap. The browser regression verifies that Relax stays at 28 pixels and that both banner items fit inside it. The Noble container measured 320 pixels in both directions with both engines. The broader audit completed 23 cache-served offline navigations and 230 layouts per engine across five text sizes and two directions. All title and header measurements stayed within their sections. The container image was pinned to `sha256:84e34788d938177a099ac64088e9419d3c470800a50c0c2ff1244e67136fb17a`.

Local `pnpm check`, `pnpm --filter @puzivo/web... build`, the foundation evidence audit and all 16 reference tests exited 0. Chromium passed all 19 cases. One WebKit run saw a service-worker load error during the existing offline restart test. Without changing the cache implementation or test, a full rerun passed all 17 cases and an additional `pnpm exec playwright test tests/smoke/first-play.test.ts --browser=webkit --grep 'touch first play reopens' --repeat-each=8 --workers=2` passed eight times. The isolated error's cause remains unverified. [Hosted retest](https://github.com/fuadoglu/puzivo/actions/runs/47700196138).

The hosted Linux retest on `d9f53d9` passed Foundation, Workspace and Database. The Workspace built all packages, passed all 19 Chromium cases including both enlargement checks, and completed the dependency audit. [Passing Linux Workspace](https://github.com/fuadoglu/puzivo/actions/runs/47700196138/job/146242339469).

All three required jobs also passed on draft PR #2 head `e6098356ee07685c15fc0042e4c7450cff8689b5`. A final loopback run of `node scripts/measure-web-starter.mjs` completed all 24 offline Chromium reloads. The precache remained at 49 files and 7,058,526 decoded bytes. The first playable tile reached p75 56 ms at 1× and 206 ms at 4× slower, and offline reload reached p75 21 ms and 59 ms. These are local loopback measurements. [Passing draft required jobs](https://github.com/fuadoglu/puzivo/actions/runs/47700536933).

## Compact local photo grids

2026-12-07 Asia/Baku. A Chromium regression with the previous production CSS reproduced a 36 CSS-pixel tile on the compact 4 × 6 photo board in a 320 × 480 touch viewport at 150% text size. It failed the shared 48 CSS-pixel target on the left-hand layout. The command was `pnpm exec playwright test tests/smoke/local-photo.test.ts --grep 'every compact local-photo grid' --reporter=line` and exited 1.

Source `9b6f594b8a663d12bde322902389068f179f8deb` preserves a 48-pixel target per column when the viewport has enough width. The compact size still uses the available height as its preferred dimension. In a short viewport the page can scroll vertically. The regression opens a generated JPEG offline and measures all tiles in 2 × 3, 3 × 4 and 4 × 6 boards. All 12 combinations of board size, writing direction and hand preference met the target, kept square tiles and retained the correct row and column order in each browser. The document stayed at 320 pixels. The rendered and decoded previews kept the selected grid's aspect ratio. A two-tap swap worked in every grid.

| Command | Observed result |
| --- | --- |
| `pnpm check` | Exit 0, workspace checks passed. |
| `pnpm build` | Exit 0, web, admin and both native Hermes bundles built. |
| `pnpm test:browser` | Exit 0, 21 Chromium cases passed. |
| `pnpm exec playwright test --browser=webkit --grep-invert 'interrupted IndexedDB write\|second touch outside'` | Exit 0, 19 WebKit cases passed. The excluded scenarios use Chromium DevTools. |
| `node scripts/validate-foundation.mjs --verify-evidence-history --verify-github-evidence` | Exit 0, 44 source revisions and 11 GitHub jobs checked. |
| `node --test scripts/foundation.test.mjs` | Exit 0, 16 reference tests passed. |
| `node scripts/measure-web-starter.mjs` | Exit 0, 24 offline reloads passed. The precache used 49 files and 7,058,728 bytes. |

The local checks ran on macOS 27.2.1 arm64, Node 24.22.2, pnpm 11.27.0 and Playwright 1.65.2. In 12 loopback samples at each CPU setting the starter reached a playable tile at p75 66 ms with no throttle and 258 ms with 4× CPU slowdown. Offline reload reached a playable tile at p75 25 ms and 91 ms, respectively. Self-review covered horizontal overflow, row and column order under RTL, square tiles, preview distortion and offline touch input. The production change is limited to CSS sizing and adds no network or storage operations, dependency or infrastructure cost. At widths below the required board width, the board remains inside its container. The browser feature evidence leaves the physical one-hand, screen-reader and native text-scaling trials open. [P03-005 plan](../../plans/P03-005.md) · [W3C target-size guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html).

A follow-up Playwright audit of the same build set the root text size to 32 pixels (200%) at 320 × 480 portrait and 568 × 320 landscape. Chromium 159.0.8154.6 and WebKit 27.2 each measured 12 grid, direction and hand combinations per orientation while offline. The smallest tile was 48 CSS pixels in all four browser and orientation runs. The audit confirmed square tiles, physical coordinate order, no horizontal overflow, preview proportions and a two-tap swap in each grid. This was a separate exploratory Node ESM run against the production Vite preview. The checked-in regression uses the 150% portrait configuration that originally failed.

Draft PR #2 head `4fa852ea6fe501b4faaebdd1c2348a8aff211321` passed Foundation, Workspace and Database. The hosted Ubuntu Workspace passed all 21 Chromium cases and the high-severity audit threshold, with two moderate findings. The database job passed local blueprint, identity and HTTP integration checks. The dedicated native matrix for the same draft was still pending at this checkpoint. [Required draft checks](https://github.com/fuadoglu/puzivo/actions/runs/47704865543) · [Native matrix](https://github.com/fuadoglu/puzivo/actions/runs/47704865526).
