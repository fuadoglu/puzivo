# Local development

Use Node 24.22.2 and Corepack 0.36.0. The workspace manifest pins pnpm 11.27.0. From the repository root:

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm check
pnpm check:expo
pnpm build
pnpm exec playwright install chromium --only-shell
pnpm test:browser
```

The workspace build produces Vite static entry points in `apps/web/dist` and `apps/admin/dist`, plus iOS and Android Hermes bundles in `apps/mobile/dist`. Native binaries require the separate [native build task](../../tasks/P01-004.md). Use `pnpm --filter @puzivo/web dev` or `pnpm --filter @puzivo/admin dev` for local browser development.

Run `bash scripts/check-blueprint.sh` to evaluate database draft constraints in a temporary Docker container. The command uses the pinned Supabase PostgreSQL image. It creates an isolated database, publishes no ports and removes the container on exit. See the [database blueprint](../architecture/DB_BLUEPRINT.md) for its scope.

The shared engine runs with strict TypeScript and exposes deterministic grid, move, generator and replay APIs. `pnpm --filter @puzivo/game-engine test` runs local property and validation checks. `pnpm test:browser` also exercises golden vectors in Chromium after the workspace build. For matching Hermes vectors, set `HERMES_BIN` to a standalone runtime built from [Hermes 260318099.0.5](https://github.com/facebook/hermes/tree/hermes-v260318099.0.5) and run `pnpm test:hermes`.

Ranked Worker integration uses `SUPABASE_RANKED_SECRET_KEY` as a server-only credential and `RANKED_NONCE_SECRET` as a separate 32-byte secret encoded in hexadecimal. The Supabase smoke command creates disposable test credentials and enables ranked play only in its synthetic database. Production ranked rollout requires timing calibration and owner approval. [Supabase backend API keys](https://supabase.com/docs/guides/getting-started/api-keys).

The API client is generated locally from `contracts/openapi.json`. Use `pnpm --filter @puzivo/api-client build` to rebuild it. The transport takes an explicit HTTPS or loopback HTTP base URL. Consumers supply auth and idempotency headers for the operations that require them.

Run `bash scripts/check-database.sh identity` for fresh and upgrade checks of the checked-in identity and lifecycle migrations. The runner uses Supabase PostgreSQL 17.11 and pgTAP, compares schema dumps and verifies transactional rollback of the additive lifecycle migration locally.

The web and Expo entry points start the same bundled photo puzzle. For web offline reopening, first open the built app once so the service worker can save its static shell. `pnpm test:browser` tests an installed offline reopen and real game completion in Chromium.

The API Worker implements `GET /v1/catalog` and `GET /v1/profile`. Its environment needs `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `CATALOG_CDN_URL` and the optional exact CORS `WEB_ORIGIN`. Configure those in the target runtime. Keep privileged keys out of the Worker and browsers. Build with `pnpm --filter @puzivo/api... build`.

`bash scripts/check-read-integration.sh` runs an isolated HTTP smoke with disposable Supabase PostgreSQL, Auth and PostgREST. It uses loopback HTTP, synthetic guests and an ephemeral signing key. It removes the containers and network on exit.

The same command verifies private sharing using synthetic guest and registered accounts. The fixture exercises the database switch in its default disabled state, enables it only inside the disposable database, then checks moderation, ownership, concurrent redemption and revocation. No media or hosted services are used.

The league fixture checks roster isolation, role changes, ownership transfer, invitation expiry and concurrent final-use redemption. It also verifies that the hosted photo-sharing switch stays disabled while league operations run.

The advertising fixture enrolls TOTP with disposable Supabase Auth and verifies MFA and advertiser scope through the Worker and PostgREST. It checks exact budgets, stale-version races, audit records and emergency pause. Player delivery remains fail-closed. To configure a local administration frontend, set the Worker’s separate `ADMIN_WEB_ORIGIN` for campaign CORS.

The Worker also implements public `GET /v1/bootstrap` and `GET /v1/countries`, and authenticated `GET /v1/challenges` and `GET /v1/sessions/{id}/result`. Use an active Supabase player profile for competition reads. Existing local game startup remains independent of these routes.

## Local curated media

Use `pnpm --filter @puzivo/media-pipeline... build` before running the operator CLI. Choose a dedicated mode-0700 work directory outside the repository. The CLI creates the directory when it is absent.

```sh
pnpm --filter @puzivo/media-pipeline media enqueue "$media_dir" "$batch_manifest"
pnpm --filter @puzivo/media-pipeline media list "$media_dir"
pnpm --filter @puzivo/media-pipeline media process-next "$media_dir"
pnpm --filter @puzivo/media-pipeline media preview "$media_dir" "$asset_id" 1 "$preview_webp"
pnpm --filter @puzivo/media-pipeline media prepare "$media_dir" "$asset_id" 1 "$release_candidate_json"
```

The manifest is an array of up to 50 objects with `assetId`, `revision`, `title`, a relative `file` and `rights` containing `license`, `sourceUrl`, `credit`, `reviewedBy`, `reviewedAt` and `expiresAt`. Timestamps use ISO UTC with milliseconds. A perpetual review has a null expiry. Asset revisions begin at 1. An optional `crop` sets integer `left`, `top`, `width` and `height` in oriented source pixels. The crop must be within the image and exactly 2:3.

Every import emits its per-file outcome on stderr and a JSON array on stdout. Exit 2 means part of the batch was rejected. Re-run the same manifest to resume accepted entries without duplicate jobs. For a changed crop or rights record, increment the revision. Inspection and processing commands use the local queue without a network service. Process one job per invocation and use `list` to review rejected or terminal items. A successful preview emits the real normalized thumbnail. A completed preparation publishes one new local file with provenance, both digests, both normalized WebP images and the six profiles. An existing destination stays intact. The queue checks license expiry before and after processing. Store the work directory and candidate artifacts privately.

### Curated catalog publication

Use the existing approved local queue. `pnpm --filter @puzivo/media-pipeline media stage <queue> <asset-id> <revision> <worldwide|AZ,TR>` requires the approved private R2 bucket name in `PUZIVO_CURATED_BUCKET` and its account endpoint in `PUZIVO_CURATED_S3_ENDPOINT`. Use a bucket-scoped AWS CLI profile that can put and read objects, and PostgreSQL connection settings and password file for the authorized staging operator. The command uses the AWS CLI v2 conditional PutObject interface and `psql`. Grant the operator only schema usage and execute on `puzivo.stage_catalog_revision`; never grant those to browser or application roles. Store both credential sets outside the repository.

The staging command verifies both hashes by reading the stored WebP objects back before recording the receipt. Retry the same asset, version and eligibility if the database write fails following upload. If a receipt conflicts, inspect the old revision and stage a new version. Avoid deleting an object whose receipt or challenges already reference it.

Use an MFA staff session with the content manager or superadmin role to send `POST /v1/admin/media/{id}/publish` with `{"version":1}` and a stable `Idempotency-Key`. An optional `startsAt` schedules its first appearance. Send `POST /v1/admin/media/{id}/archive` with the same revision and a new idempotency key to archive it. Retain the R2 catalog objects according to their recorded rights. The archive endpoint preserves eligible previously released objects for existing references.

The approved `CATALOG_CDN_URL` must route `/catalog/*` to the Worker. Configure `CATALOG_ORIGIN` as a private curated R2 binding on that route. Verify the domain has no alternate public R2 origin and honors `Cache-Control: private, no-store`. Without the private binding, do not enable geographic delivery. Verify deployed country context, normal and expired rights, and costs before onboarding content.
