# Portable locale resolution and web gesture verification

Source revision `5e66b0c7679127ab158098fdb0d1f3db3cbc4a1e` on macOS ARM64 with Node 24.22.2, pnpm 11.27.0 and Playwright 1.65.2.

- `pnpm install --frozen-lockfile`, `pnpm --filter @puzivo/web... build` and `pnpm --filter @puzivo/admin build` exited 0. The built player JavaScript is 74.82 kB gzip. The package adds no external dependency or infrastructure call.
- `node scripts/validate-foundation.mjs` reported no errors. `node --test scripts/foundation.test.mjs` passed 14 tests. `pnpm check` exited 0, including five locale tests. Their coverage includes canonical tags for all 30 candidates, ordered and invalid locale hints, separated Chinese scripts, unshipped catalogs and RTL direction. Two existing nonfatal Biome diagnostics remain in the mobile image helper and web CSS.
- `pnpm test:browser` passed 10 in Chromium. `pnpm exec playwright test --browser=webkit --grep-invert 'reloading after an interrupted IndexedDB write' tests/smoke/first-play.test.ts tests/smoke/local-photo.test.ts` passed six. The omitted forced-renderer-crash case uses the Chromium DevTools Protocol and passed in Chromium.
- Both engines reopened the starter offline with an Arabic device preference and verified English left-to-right metadata, no external requests, unchanged board geometry and successful completion.
- The first extended WebKit run revealed that Escape could allow a swap after a pointer press moved focus outside the board. The corrected regression blurs focus during a drag and requires the target highlight to clear before release, the tiles to stay in place, and the next drag and keyboard commands to work.

The browser entry reads `navigator.languages` locally and accepts no geography inputs. The shared resolver accepts a country default only as a caller-selected language tag. Release activation still requires manual preference storage and reset, native adapter verification, the 30 locale message catalogs, and linguistic review for each enabled language. P03-002 still requires its physical-device trial.
