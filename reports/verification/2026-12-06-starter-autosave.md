# Starter autosave verification

Implementation commit `345a00aa4049267695889ce265c1d89d6058090d`.

- `pnpm --filter @puzivo/first-play test` passed all five cases. An isolated writer ran the production SQLite statement inside an open transaction and emitted its pre-commit marker. The test sent SIGKILL and reopened the database from a new connection. The earlier committed board survived and retrying the interrupted move advanced the revision once. The test also rejected a stale actor's write and kept selection when a durable write failed.
- `pnpm test:browser` passed seven cases. The app committed one move in IndexedDB. The test crashed the Chromium renderer during the next write callback before the transaction completed. A recreated page showed the earlier board. Retrying the move saved it exactly once. Existing offline play, accessible controls and hand placement passed.
- `pnpm check`, `pnpm check:expo`, the frozen lockfile install and `pnpm build` passed. The builds emitted both Hermes bundles. The high-severity audit command returned success and reported two moderate findings.
- The Pixel 6 emulator passed the clean release install and native relaunch after a committed move. The fixture confirmed that the emulator had no default network. The iOS simulator release relaunch remains pending. [Passing Android job](https://github.com/fuadoglu/puzivo/actions/runs/47605787830/job/145943946489) · [Latest native matrix](https://github.com/fuadoglu/puzivo/actions/runs/47606517096).

Self-review checked durable commit visibility, stale-tab writes, process termination, malformed stored state, storage failures, and replay after rollback. The local row contains a non-secret permutation and format revision. Startup reads one small record and a move performs one conditional write without network, accounting or ranking effects. No user data or credentials enter local test results. Mobile latency and screen-reader verification are open. [Autosave decision](../../docs/adr/0022-autosave-before-completion.md) · [Expo SDK 58 SQLite](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/) · [IndexedDB durability](https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/transaction).

A separate WebKit run used a 320-pixel iPhone SE profile. Touch swap, compact left-hand placement and IndexedDB recovery on an offline reopen passed. This was browser emulation. The release native app results are tracked in the [GitHub job matrix](https://github.com/fuadoglu/puzivo/actions/workflows/native-development.yml).

A separate Chromium check opened two real browser tabs. The stale tab could not replace the committed permutation and reloaded the saved board.
