# ADR-0015 — Official score ledger

Accepted for P06-001. Newly accepted official results write one award in the same transaction. A migration backfills already accepted results through the same constraint path. Pending, rejected and review results carry no award. The award stores the original accepted score, and a separate total records its current effective points.

The correction ledger requires an active actor and a reason. A conditional total update serializes corrections and preserves the 0–1,000 range. Existing award and correction entries are immutable. Account removal clears correction actor attribution without altering the amount or the recorded reason. The future moderation workflow must enforce authorization and data retention.

Session issuance, replay admission and global and private ranking operations retain their dependencies. The migration exposes no client write or correction operation.
