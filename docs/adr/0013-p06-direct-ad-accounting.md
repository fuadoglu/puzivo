# ADR-0013 — Exact direct-ad accounting

Accepted for P06-001. A direct CPM or CPC decision freezes campaign price, creative, currency, geography and the UTC budget day. Its exact amount uses thousandths of a currency minor unit. A decision and its reserve entry must commit together. The ledger permits one terminal release or settlement and requires the matching immutable event for settlement. Fixed sponsorship remains a separate workflow.

Each new ledger entry updates lifetime and daily balances atomically, locking the campaign before the daily balance. Duplicate inserts do not adjust balances. A blocked daily update rolls back the entire transaction. Advancing a direct decision requires server-authorized delivery and a stock of eligible campaign assets. The accounting boundary independently refuses new reservations while advertising is disabled. It permits release of existing reservations during shutdown.

Only trusted server workflows will write these relations. The advertising policy, reservation and event endpoints, expiry reconciliation, reporting and hosted rollout retain their dependencies and approvals. [PostgreSQL row triggers](https://www.postgresql.org/docs/17/sql-createtrigger.html).
