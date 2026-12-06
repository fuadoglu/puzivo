# Local web starter benchmark

Date 2026-12-06. The production web sources are from `7235ab504ada9ccdd23ecc85fa6675dacc5af7f2`. The evidence-only commits through `a16ff958bff4abb5aa37bd6969c26f2155dbd78a` leave those sources unchanged. Build and benchmark commands used Node 24.22.2, Chromium 159.0.8154.6 and macOS with Darwin 27.2.0 on arm64. Vite served the production build on loopback. Browser contexts used a 320 × 670 viewport and touch input. All 24 reloads received the main document from the service worker and revealed an enabled puzzle tile with the browser offline.

| Chromium CPU setting | Fresh sessions | First enabled tile p50 / p75 / p95 | Service worker control p50 / p75 / p95 | Offline reload to enabled tile p50 / p75 / p95 |
| --- | ---: | ---: | ---: | ---: |
| 1× | 12 | 56 / 58 / 211 ms | 123 / 124 / 269 ms | 20 / 21 / 30 ms |
| 4× slower | 12 | 201 / 203 / 209 ms | 222 / 225 / 231 ms | 58 / 60 / 82 ms |

The script reads the browser's navigation-relative time immediately after each assertion. The measurements include browser automation polling and use nearest-rank percentiles. With 12 samples, p95 is the highest observation. The versioned precache manifest contains 49 files totaling 7,058,289 decoded bytes, roughly 6.73 MiB. The manifest fits the worker's existing 64-file and 12 MiB limits. Decoded bytes measure the version footprint and do not measure network transfer or peak use across versions. The benchmark made no calls to hosted service providers.

| Command | Result |
| --- | --- |
| `pnpm build` | PASS, exit 0 for the production workspace build |
| `node scripts/measure-web-starter.mjs` | PASS, exit 0 for 24 fresh-context measurements and offline reloads |

Rebuild after switching revisions because the script reads the current contents of `apps/web/dist`. Hardware, browser versions, CPU load and the local transport affect timings. AT-QA-002 and G6 remain open for named handset release runs, gesture latency, frame timing, crash-free sessions, hosted API timings and provider utilization. The run leaves all release targets unchanged. [Benchmark plan](../../plans/P14-002.md) · [Performance budgets](../../quality/performance-budgets.json).

## Completion and touch corrections

2026-12-06. After building source `a5813bbf0fedb37692ab4dd6396e6701dc668b60` with `pnpm --filter @puzivo/web... build`, ran `node scripts/measure-web-starter.mjs` twice using the same local Chromium version, viewport and network profile. The build and both measurements exited 0. All 48 fresh sessions also passed offline reload. The production precache held 49 files and 7,058,473 decoded bytes, within the current limits of 64 files and 12 MiB.

| Chromium CPU setting | First enabled tile p75, runs 1 and 2 | Service worker control p75 | Offline reload p75 |
| --- | ---: | ---: | ---: |
| 1× | 68 and 65 ms | 158 and 157 ms | 25 and 25 ms |
| 4× slower | 284 and 242 ms | 310 and 266 ms | 96 and 93 ms |

The difference between successive runs shows the sensitivity of this small local sample to timing variation. The results cover the production web starter on loopback. Reference handsets and hosted performance remain open under AT-QA-002 and G6.
