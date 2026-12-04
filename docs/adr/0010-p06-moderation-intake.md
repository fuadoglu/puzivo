# ADR-0010 — Scoped moderation intake

Accepted for P06. Signed players with active profiles can submit reports and block peers they can identify through an active shared league.

- Player targets use the opaque membership ID exposed by the roster. League reports require active membership. Media reports require a currently public catalog asset or an owner or grant relationship to the private upload. A retained grant allows reporting after access expires. Result reports are limited to the caller’s stored official results. An ad report requires a delivery record, which is pending.
- Atomic writes bind the idempotency digest to the actor, action and payload. The report quota is 10 new attempts per account per hour. The block quota is 30 new attempts per account per minute. Committed retries return the same acknowledgement.
- Intake stores a private queue row and returns only its opaque acknowledgement. Block writes reuse the existing access relationship so roster filtering, league invite redemption and private puzzle checks enforce it. Operational review, appeal, legal retention and hosted release remain subject to their existing approvals.
