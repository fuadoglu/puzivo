# ADR-0011 — Advertiser-scoped creative provenance

Accepted for P06 schema work. A creative revision joins an editable campaign to advertiser-approved WebP media and an optional approved HTTPS host. The media registry preserves the content digest, license reference, advertiser ownership and revocation state. The object key binds to the approved media ID and digest.

The database uses exact host matching per advertiser. User information, fragments, nondefault ports, backslashes and whitespace are rejected before a revision can reference a destination. A missing destination supports non-clickable creatives. Revisions and the recorded media provenance are immutable. Database locks serialize creation with campaign and approval state changes.

The hosted media approval pipeline, creative API and publication workflow retain their dependencies. Activation and click handling must check current rights and destination approvals again. The schema introduces no delivery path or changes to the global flags.
