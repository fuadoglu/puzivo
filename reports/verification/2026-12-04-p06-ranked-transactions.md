# P06-003 ranked transaction verification, 2026-12-04

The standard GitHub Actions runner verified the server code in a clean checkout with real disposable Supabase Auth and PostgREST. The database job ran versioned migrations, rollback and restore checks, budget accounting races and the signed ranked transaction suite. [Database job](https://github.com/fuadoglu/puzivo/actions/runs/47347379241/job/145090725564).

Concurrent starts with the same key returned one session and the same nonce. Concurrent submissions from independently validated Workers returned one result and produced one official score award. Changed payloads under a committed key returned 409. A different player could neither inspect nor submit the session. Direct player credentials lacked execution grants on the trusted mutation. An illegal replay was rejected, and the expired session received no score.

The ranked gate defaults to disabled. Only the synthetic test database enabled it. Production timing calibration, replay retention and client rollout stay within their existing acceptance and owner approval. The full ranked suites ran remotely after local disk pressure limited new container use. [Ranked transaction decisions](../../docs/adr/0018-p06-ranked-transactions.md).
