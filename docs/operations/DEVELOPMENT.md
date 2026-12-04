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

Run `bash scripts/check-blueprint.sh` to evaluate database draft constraints in a temporary Docker container. The command expects the documented Supabase PostgreSQL image to exist locally. It creates an isolated database, publishes no ports and removes the container on exit. See the [database blueprint](../architecture/DB_BLUEPRINT.md) for its scope.
