# ADR 0019 Control Center staff roles

Accepted 2026-12-06.

Staff privileges come from private database grants for an active registered profile. The API revalidates the session through Supabase Auth and PostgreSQL requires the verified AAL2 claim plus the current registered Auth account. Each staff route has an explicit role allowlist. Anonymous sessions, ordinary registered sessions and service-role API credentials cannot use the staff RPC. An advertised role is not an authorization decision for another route.

An authorized database operator provisions and revokes staff grants using `puzivo.set_control_center_role`. Grants are maintained under a profile row lock. A repeated change has no second effect. Grant and revocation append an audit entry in the same transaction. The journal keeps the operator login, public player number, action, role, reason and timestamp. Client and service-role API keys cannot call the provisioning function or rewrite history.

The first protected routes provide role discovery, curated catalog summaries, moderation case summaries, aggregate operational counts and superadmin-only audit. Moderation responses exclude reporter identity and evidence. No route exposes raw private media or storage keys. Staff ad managers still use separate advertiser MFA and scope checks for campaign operations. Staff roles alone cannot change campaigns or deliver ads.

Keep P13-002 management mutations and UI behind their own dependencies. Disable the Worker routes and revoke the staff read RPC if rollback is needed. Preserve the audit history during rollback.
