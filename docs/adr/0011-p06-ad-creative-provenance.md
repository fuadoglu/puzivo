# ADR-0011 — Advertiser-scoped creative provenance

Accepted for P06 schema work. A creative revision joins an editable campaign to advertiser-approved WebP media and an optional approved HTTPS host. The media registry preserves the content digest, license reference, advertiser ownership and revocation state. The object key binds to the approved media ID and digest.

The database uses exact host matching per advertiser. User information, fragments, nondefault ports, backslashes and whitespace are rejected before a revision can reference a destination. A missing destination supports non-clickable creatives. Revisions and the recorded media provenance are immutable. Database locks serialize creation with campaign and approval state changes.

The creative draft endpoint requires a registered MFA session and a server-assigned advertiser grant. It allocates revision numbers under the campaign lock and writes one receipt and audit event. The hosted media approval pipeline and publication workflow retain their dependencies. Activation and click handling must check current rights and destination approvals again. Draft creation leaves the delivery flag intact.
