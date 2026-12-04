# Threat model and release blockers
Assets: accounts, scores, private photos, advertiser money, admin credentials, licenses, availability. Trust boundaries device/browser untrusted, edge/API, DB, object storage, media processor, third parties. Abuse cases and controls:
- forged score/replay/bot: deterministic replay, server timing, rate limits, attest where supported, pending review and appeal; no bot-proof claim.
- guest farming/token theft: quotas, CAPTCHA where supported, secure tokens, rotation/revoke, no hardware fingerprint.
- IDOR/league leak: RLS + explicit membership, hashed invite, short signed URLs, private cache disabled, adversarial tests.
- image bombs/malware/metadata: isolated decoder, size/pixel/CPU limits, strip EXIF, quarantine and moderation, no SVG.
- ad fraud/overspend/geo spoof: trusted edge geo, signed decisions, atomic ledger, idempotency, anomaly review, no client billing trust.
- admin takeover: MFA, least privilege, audit, restricted secrets, emergency revoke.
- XSS/CSRF/open redirect: encode user text, CSP, HTTPS allowlist, origin/CSRF protection for cookie sessions, no arbitrary HTML.
- dependency/CI supply chain: lockfiles, pinned action SHAs, least permissions, no secrets on untrusted PR, scanning/license review.
- availability/cost attacks: per-route limits, bounded payloads, circuit breakers, cache, usage alerts, fail local.
Privacy: data inventory, purpose/retention/deletion/export, consent records, no raw location or photo in logs, redact tokens, data processor agreements and regional transfer review. UGC report/block/moderation response process required before sharing. Age policy, Apple/Google rules, ATT/UMP as applicable, privacy labels/data safety, account deletion, app-ads.txt and SDK disclosures before release. Legal review not supplied by this document.
Incident response: owner contact, disable feature/campaign, revoke credentials, preserve minimal evidence, restore tested backup, notify as legally required. Critical/high unresolved security issues block affected release. No secrets in public repo; private visibility recommended but not changed without authorization.
