# ADR-0012 — Versioned API contract verification

Accepted for P06-002 under AT-API-002. Contract acceptance uses the full versioned OpenAPI source, a compiled generated client and negative payload and authorization checks. The public read and deletion-receipt exceptions are explicit. Shared JSON errors and retry headers use versioned definitions. The Worker exposes retry timing to approved browser origins.

Feature delivery and full cross-role authorization are tracked by their implementation tasks and G4. Production operations require their own runtime, provider and release evidence.
