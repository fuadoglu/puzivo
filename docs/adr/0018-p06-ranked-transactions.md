# ADR-0018 — Ranked session and result transactions

Accepted for the P06 implementation. The Worker verifies the Supabase player session before using its backend credential. A private PostgREST transaction binds the attempt to the verified actor, published challenge, licensed asset version, ruleset and ranking geography. Ranked issuance defaults to disabled.

The Worker derives an opaque nonce with a dedicated HMAC key. A matching start retry reproduces the original nonce. PostgreSQL stores a digest and limits each actor to one attempt per challenge. Newly issued sessions expire within 20 minutes and when the challenge or asset rights expire sooner. The server preserves a committed submission receipt across retransmissions and rejects a mismatched request digest.

The Worker validates replay order and completion with `@puzivo/game-engine`. PostgreSQL calculates the score from its observed elapsed time and the frozen reference. This ruleset allows validated group moves. Commit rechecks ownership, time and publication before storing the result and award. The server stores the replay digest for idempotency. The P09 review and retention workflow must separately specify replay artifacts and timing calibration before ranked rollout.
