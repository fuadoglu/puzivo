# State transitions and consistency
All mutation requests authenticated unless explicitly public. Server time, optimistic version, atomic transaction and idempotency. Invalid transitions return conflict; no partial side effects.
| Entity | From | Event | To | Guard |
|---|---|---|---|---|
| Game local | new | start | playing | valid frozen board |
| Game local | playing | suspend | paused | durable state |
| Game local | paused | resume | playing | valid save |
| Game local | playing | solved | completed | permutation identity |
| Ranked session | issued | submit | validating | unexpired, nonce, one attempt |
| Ranked session | validating | valid | accepted | replay, timing, risk |
| Ranked session | validating | suspicious | review | integrity flag |
| Ranked session | validating | invalid | rejected | reason |
| Ranked session | issued | expiry | expired | server deadline |
| Ranked session | review | resolve | accepted/rejected | audited reviewer |
| Media | uploaded | validate | quarantined | scoped upload |
| Media | quarantined | process | processing | lease acquired |
| Media | processing | success | ready | sanitized output, moderation pass |
| Media | processing | failure | failed/rejected | retry policy |
| Media | ready | publish | published | rights, crop, scope approved |
| Media | published | revoke/archive | archived | no new access |
| Campaign | draft | submit | review | complete creative, budget, scope |
| Campaign | review | approve | active | start/end, policy, owner role |
| Campaign | active | pause | paused | immediate decision denial |
| Campaign | paused | resume | active | budget/date/consent valid |
| Campaign | active/paused | expiry | ended | server UTC |
| Ad decision | reserved | verified billable event | settled | frozen CPM viewable or CPC click metric, unique event, within TTL |
| Ad decision | reserved | expiry/cancel | released | no settlement |
| Invite | active | redeem | active/exhausted | hash, expiry, atomic use count |
| Invite | active | revoke/expire | revoked/expired | server time |
| Account | guest | link | registered | same ID or explicit merge |
| Account | active | delete request | deleting | reauth as applicable |
| Account | deleting | complete | deleted | revoke, purge, lawful retention |
Race invariants: exactly one terminal result per official attempt; at most one settlement per decision; expired or paused campaign cannot issue or authorize display of new decisions; no budget negative; revocation prevents new private access, not copies; outbox retry never duplicates side effects. Corrections are append-only records, not mutation of financial history.
