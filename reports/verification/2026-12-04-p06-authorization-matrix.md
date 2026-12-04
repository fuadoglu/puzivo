# P06-004 authorization verification, 2026-12-04

Revision `43c7edab04af54001ebb82893c4af925cf951312`. GitHub Actions ran fresh and populated Supabase databases and real Auth and PostgREST. The `database` job exited 0. [Authorization database job](https://github.com/fuadoglu/puzivo/actions/runs/47348427671/job/145094314995).

- **Database role matrix.** Six new assertions covered all six public application projections and nine RPCs, client grants, direct table write denial, sensitive columns and caller-context RLS. Each migration path passed 394 pgTAP assertions. Twenty additive rollback rehearsals, fourteen restore checks and seven accounting race assertions passed.
- **Signed HTTP matrix.** The suite exercised anonymous, signed guest, registered and advertiser MFA callers. Direct profile mutations, cross-tenant reporting and ungranted campaign operations were denied. The before and after snapshots were identical for denied writes. The authorized owner could submit a report for their own result. Existing media, league, advertising and ranked cases also passed.

The first run exposed a `pgTAP` collation ambiguity while comparing PostgreSQL catalog names. The revised tests compare ordered JSONB arrays using a consistent sort collation. This report records automated checks and self-review. Hosted media, other admin workflows, production identity provisioning, application performance and release retain their respective gates. [Authorization matrix](../../docs/security/ACCESS_MATRIX.md).
