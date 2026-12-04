# ADR-0017 — Private media job and variant storage

Accepted for P06-001. Each upload revision has at most one sanitization job and one purge job. The queue stores a digest of the bounded worker lease and supports at most five attempts. A sanitization job records private portrait WebP variants and requires both a master and a thumbnail before completion. Object keys bind upload ID, revision, variant type and content digest.

A live variant requires a current sanitizer lease to be recorded. Content and storage references are immutable. An eligible purge requires an active lease before recording object removal. The registry preserves live variants and permits deletion once the purge has been recorded. Raw bytes, processor credentials, and variant URLs remain outside client-readable tables.

The hosted processor must implement lease ownership, input validation, moderation, storage checks and approval as part of P08. Private media sharing defaults to disabled.
