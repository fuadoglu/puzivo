# ADR-0009 — Optional online identity bootstrap

Accepted for P06 schema and API work. Local puzzle play keeps its offline installation UUID. The server bootstrap runs after Supabase Auth supplies a valid guest or registered bearer.

- The authenticated subject provisions one profile with a sequence-assigned player number. A global installation UUID can belong to one profile. Actor and installation locks serialize retries and competing claims without treating the installation UUID as an authentication secret.
- A digest binds each idempotency key to its actor, installation and requested locale. First use resolves against shipped locales and defaults to English. Subsequent calls preserve the profile and assign no ranking country. Deleting accounts, banned users and stale attempts cannot re-create a profile or claim an existing installation.
- Tables deny direct client access. A security-invoker transport wrapper calls a fixed-search-path RPC and uses the verified PostgREST JWT subject. Verified Auth sessions also pass the Worker check. Output is scoped to the caller and private, no-store.
- Fresh mutation keys have a fixed 30-per-minute account limit. Guest provider signup controls, official account linking and merge, and durable local progress synchronization retain their dependencies.
