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

The API client is generated locally from `contracts/openapi.json`. Use `pnpm --filter @puzivo/api-client build` to rebuild it. The transport takes an explicit HTTPS or loopback HTTP base URL. Consumers supply auth and idempotency headers for the operations that require them.

Run `bash scripts/check-database.sh identity` for fresh and upgrade checks of the checked-in identity and lifecycle migrations. The runner uses Supabase PostgreSQL 17.11 and pgTAP, compares schema dumps and verifies transactional rollback of the additive lifecycle migration locally.
