# First play and P06 reads verification — 2026-12-04

Implementation revisions are `f64edddcfea0b567f4cdad228af321b81f3aee55` for P03 and `b638134f037b4433a5bda1c072dcf76a45140601` for the combined P03 and P06 slices. The host ran macOS 27.2.1 arm64, Node 24.22.2 and pnpm 11.27.0.

## P03-001 first playable puzzle

- Clean detached checkout. `pnpm install --frozen-lockfile`, `TURBO_FORCE=true pnpm check` and `pnpm build` exited 0. The real Tipsoo Lake photo uses the same 960 × 1440 cropped source in both app platforms. [Provenance](../../assets/starter/PROVENANCE.md).
- `pnpm test:browser` exited 0 with five Chromium tests. The two new first-play cases reopened a cached app with networking disabled, solved by touch on a 320 px viewport, verified preview decoding and replay, cancelled an out-of-bounds drag, and finished a separate run by keyboard. Visual inspection covered 390 × 844 and 1000 × 820 viewports.
- Expo Doctor passed 20 of 20 checks. The iOS and Android Hermes export manifests both contain the photo, and the exported JPEG matches the checked-in SHA-256. Device launches, full gesture parity across platforms and real-device accessibility remain unverified.
- Web first play uses an eligible static cache after an initial delivery. The build cache only contains the shell and emitted asset allowlist. Cached reopen runs a fresh starter board. Durable progress remains under P05.

The web asset weighs 327,461 bytes and the JavaScript entry is about 71 kB gzip. No device cold-launch timings were measured.

## P06 schema and HTTP contract

- `bash scripts/check-blueprint.sh` and `bash scripts/check-database.sh identity` exited 0. Fresh and populated upgrade runs each passed 36 pgTAP cases. Both additive transactions were exercised with rollback. The seeded identity and installation survived upgrade, and public and internal schema dumps matched.
- `pnpm check` passed seven Worker HTTP tests, five generated-client tests, ten engine tests, two first-play unit tests and 13 foundation tests. Redocly validated 71 operations. The Hermes vector command matched all 24 generator vectors.
- `bash scripts/check-read-integration.sh` exited 0 with disposable Supabase PostgreSQL 17.11, Auth v2.197.0 and PostgREST v16.5. The Worker returned the published catalog projection, both signed guests received their own profiles, a cross-user PostgREST query returned zero rows, and an invalid signature received 401. The runner uses synthetic data, random signing material and loopback-only HTTP.
- Local workflow lint passed. A remote run, deployment verification, remaining P06 routes and production transaction and role coverage are open. A catalog page uses one upstream request and a protected profile uses two. Load, production quotas and catalog publication workflows remain outside this read slice.

Self-review addressed non-semantic browser controls, a React Native style export mismatch, the PostgreSQL standalone image's authentication helper difference, and loopback access for the disposable HTTP services. Negative tests cover malformed and duplicate cursors, draft or restricted catalog visibility, unexpected upstream data, direct internal schema access, altered tokens, caller-selected profile IDs and deletion state. The read path never exposes raw upstream error details.

The audit found the existing two moderate dependency advisories and exited 0 at the high-severity threshold. All changes and checks in this continuation were local.
