# Web starter cache verification

Source revision `df082be1e0ceee09872c1d3f1240a9d62a587ca8`. Scoped evidence for P05-002 and AT-OFF-002. macOS 27.2.1, Node 24.22.2, pnpm 11.27.0, Vite 8.4.1 and Playwright 1.65.2.

| Command | Exit | Observed result |
| --- | ---: | --- |
| `node --test apps/web/offline-manifest.test.mjs` | 0 | Three cases passed. Build output is deterministic and changes with file bytes or worker code. The 64-entry limit, missing HTML shell and exact 12 MiB boundary were exercised. |
| `pnpm check` | 0 | Workspace checks passed. Biome reported existing advisories in the native photo helper and hand-layout CSS. |
| `pnpm build` | 0 | Nine workspace builds passed. The web worker manifest names four static files totaling 572,531 decoded bytes. |
| `pnpm test:browser` | 0 | Thirteen Chromium tests passed, including interrupted IndexedDB write recovery. |
| `pnpm test:browser --browser=webkit tests/smoke/offline-update.test.ts tests/smoke/local-photo.test.ts tests/smoke/first-play.test.ts --grep-invert 'interrupted IndexedDB write'` | 0 | Nine WebKit tests passed. An earlier run including the existing renderer-crash test failed because Playwright exposes its CDP session only in Chromium. |
| `node scripts/validate-foundation.mjs --verify-evidence-history` | 0 | Checked 33 recorded source revisions and all foundation registries. |

Both browser engines ran a real service worker with two versions of the built application. An HTML response with the wrong digest rejected the install. A partial rollback to the active worker also rejected the install while keeping its existing cache. A successful update pruned retired starter files and preserved an unrelated cache. After the test deleted the current static cache, an online reload restored it. The next offline reload resumed the saved move and decoded the 960-pixel-wide bundled image. The local-photo suite still showed zero HTTP requests during the photo round.

The 12 MiB and 64-file limits apply per release. The old release remains available until its controlled pages close. Browser quotas and origin-wide data removal are controlled by the browser. Restoration needs a matching copy of the release on the server and preserves the separate game database when that database is present. Hosted delivery, device storage pressure, the licensed 20–30 image pack and native catalog acceptance remain open. AT-OFF-002 and its registry prerequisites retain their current status.
