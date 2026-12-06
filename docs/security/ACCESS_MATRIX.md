# Authorization matrix (normative baseline)
Deny all unspecified rights. Guest means authenticated anonymous account, not unauthenticated browser. Offline local play uses no server.
| Resource | Public | Authenticated guest / registered | League member | Owner | Admin |
|---|---|---|---|---|---|
| Published catalog | read | read | read | read | content manager publish |
| Profile | minimal public fields | own read/update nickname/preferences | same | same | moderator limited lookup |
| Official result | public sanitized rank | own submit via server | same | same | audited correction, never direct update |
| Private media | none | own upload to quarantine | read via short signed URL if granted | revoke/delete | moderator case-scoped access |
| League | no private metadata | create/join via invite | own league read/leave | manage roles/invite/transfer | moderator scoped |
| Invite token | none | redeem via server with auth | no raw token list | issue/revoke | audited support |
| Campaign | none | eligible creative only | same | same | ad manager scoped CRUD |
| Budget ledger | none | none | none | none | analyst aggregate; privileged service transaction |
| Audit | none | none | none | none | security/admin read; append-only service |
| Reports | none | create own | same | same | moderator resolve |
| Account deletion | request path | own authenticated request | same | same | service workflow |
No client service-role. Public views exclude auth UUID, email, IP, token, raw replay, private assets. MFA for admin privileged writes. Every row and RPC needs explicit RLS/role tests; SQL grants and app checks both. Guest quotas/risk controls separate from registration. Age policy may disable sharing and ads; no bypass by guest.

The P06 test matrix covers every exposed application projection and RPC. Guest and registered sessions have the same own-profile scope. Advertising management requires MFA and a scoped advertiser grant. The ranked transaction runs through the backend role. Internal tables and protected columns deny direct access to client roles. Content management and other privileged role workflows retain P13 and G4 verification.

## Control Center staff reads

Every staff view requires a registered AAL2 session, an active profile and a current server-controlled grant. Signatures and issuer are verified before PostgREST evaluates the role. The browser can use the configured admin origin.

| View | Role access |
| --- | --- |
| Own staff roles | Any staff role |
| Curated catalog revisions | Content manager, superadmin |
| Moderation queue metadata | Moderator, superadmin |
| Aggregate catalog and open-case counts | Analyst, superadmin |
| Staff grant and revocation audit | Superadmin |

Ad managers use the independent advertiser grant for campaign operations. Staff grants and the local authorization audit confer no raw media access. [ADR-0019](../adr/0019-control-center-roles.md).
