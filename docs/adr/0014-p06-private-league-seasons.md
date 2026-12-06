# ADR-0014 — Private league season snapshots

Accepted for P06-001. Weekly seasons start on Monday at midnight UTC. Monthly seasons start on the first day at midnight UTC. A draft captures the league’s current cadence when published. PostgreSQL rejects overlapping published windows for the same league, including around cadence changes. [PostgreSQL range constraints](https://www.postgresql.org/docs/17/rangetypes.html#RANGETYPES-CONSTRAINT).

A published season freezes curated challenge schedules and reference times. The licensed catalog revision must cover the challenge window at publication. The later play and media handlers must check current catalog eligibility, including emergency takedowns. Private photo challenges retain their sharing and moderation prerequisites.

Standings accept entries after the season ends and before finalization. Composite foreign keys keep membership attribution inside the same league. Deleting a member clears the attribution and preserves the anonymous snapshot total. Member-facing reads, score validation and scheduling operations retain their existing requirements.
