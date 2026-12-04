# ADR-0004 — Local first play and scoped API reads

Accepted for the P03-001 and P06 development slices. Native launch, regional publication and release approval keep their existing gates.

## Local first play

- Starter v1 uses Tipsoo Lake, a captioned National Park Service public-domain photo. The frozen portrait derivative and source checksum have a provenance record. Seed 42 produces a three-swap solution and the existing engine controls moves and seam joining.
- Web and Expo share selection, swapping and tile coordinates. Web uses accessible DOM tile buttons with CSS crops for the six-piece board. Expo uses clipped native images and tap controls. These renderers keep image coordinates separate from screen-reader labels.
- The web service worker precaches the completed build's HTML, code, styles and artwork. It covers only the app entry and the emitted static allowlist. The browser needs one successful delivery and cache installation before offline reopening. The native export embeds a static asset reference. Progress durability and full native gestures remain separate tasks.

## P06 catalog and own profile

- The private catalog table stores publication state, immutable content and rights provenance. The public projection exposes worldwide records only after publication and before rights expiry. Each asset has one published revision and the cursor orders by stable asset ID. The image key is derived from ID, version and SHA-256 under the configured public CDN origin.
- Security-invoker views and column grants enforce database RLS for public catalog and authenticated own-profile reads. API roles retain no usage on the internal data schema. Profile authorization uses verified PostgREST session claims with an active row check. The Worker checks issuer, audience, role and expiry and delegates signature verification to Supabase Auth before forwarding the same token to PostgREST.
- Catalog reads have one bounded upstream request. Authenticated profile reads have two. The Worker validates public response fields, sends private no-store headers and keeps credentials and upstream error details out of responses. Publication mutations, country eligibility, authenticated account bootstrap and production authorization review remain separate.
