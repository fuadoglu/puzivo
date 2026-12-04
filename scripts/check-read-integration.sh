#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/supabase-test-images.sh

gateway_port="${PUZIVO_SMOKE_GATEWAY_PORT:-54827}"
gateway_url="http://127.0.0.1:${gateway_port}"
suffix="$(openssl rand -hex 6)"
network="puzivo-reads-${suffix}"
database="puzivo-db-${suffix}"
rest="puzivo-rest-${suffix}"
auth="puzivo-auth-${suffix}"
secret="$(openssl rand -hex 32)"

cleanup() {
  docker rm -f "$auth" "$rest" "$database" >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
}

pnpm --filter @puzivo/api... build
database_image="$(puzivo_test_image postgres)"
rest_image="$(puzivo_test_image postgrest)"
auth_image="$(puzivo_test_image gotrue)"
docker network create "$network" >/dev/null
trap cleanup EXIT

docker run --detach --rm --pull=never --network "$network" --name "$database" \
  --env POSTGRES_HOST_AUTH_METHOD=trust --entrypoint docker-entrypoint.sh \
  "$database_image" \
  postgres -c listen_addresses='*' >/dev/null
for ((attempt = 0; attempt < 30; attempt++)); do
  if docker exec "$database" sh -c 'case "$(cat /proc/1/comm)" in postgres|.postgres-wrapp) exit 0;; *) exit 1;; esac' &&
    docker exec "$database" pg_isready -U postgres -q; then
    break
  fi
  sleep 1
done
for migration in supabase/migrations/*.sql; do
  docker exec -i "$database" psql -XqAt -U postgres -v ON_ERROR_STOP=1 < "$migration"
done

# Publish only test HTTP ports on loopback. The database has no published port.
docker run --detach --rm --pull=never --network "$network" --name "$rest" \
  --publish "127.0.0.1::3000" \
  --env "PGRST_DB_URI=postgres://authenticator@${database}/postgres" \
  --env PGRST_DB_SCHEMAS=public --env PGRST_DB_ANON_ROLE=anon \
  --env PGRST_DB_USE_LEGACY_GUCS=false --env "PGRST_JWT_SECRET=$secret" \
  "$rest_image" >/dev/null

docker run --detach --pull=never --network "$network" --name "$auth" \
  --publish "127.0.0.1::9999" \
  --env GOTRUE_API_HOST=0.0.0.0 --env GOTRUE_API_PORT=9999 \
  --env "API_EXTERNAL_URL=${gateway_url}/auth/v1" --env "GOTRUE_SITE_URL=$gateway_url" \
  --env GOTRUE_DB_DRIVER=postgres \
  --env "GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin@${database}/postgres?sslmode=disable" \
  --env "GOTRUE_JWT_SECRET=$secret" --env "GOTRUE_JWT_ISSUER=${gateway_url}/auth/v1" \
  --env GOTRUE_JWT_AUD=authenticated --env GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
  --env GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED=true \
  --env GOTRUE_MAILER_AUTOCONFIRM=true \
  "$auth_image" >/dev/null

rest_url="http://$(docker port "$rest" 3000/tcp)"
auth_url="http://$(docker port "$auth" 9999/tcp)"
for ((attempt = 0; attempt < 30; attempt++)); do
  if [[ "$(docker inspect --format '{{.State.Running}}' "$auth")" != true ]]; then
    printf '%s\n' 'Disposable Supabase Auth exited before its health check.' >&2
    exit 1
  fi
  if curl --fail --silent --max-time 2 "$auth_url/health" >/dev/null &&
    curl --fail --silent --max-time 2 "$rest_url/puzivo_catalog_public?limit=1" >/dev/null; then
    break
  fi
  sleep 1
done
curl --fail --silent --show-error --max-time 5 "$auth_url/health" >/dev/null
curl --fail --silent --show-error --max-time 5 "$rest_url/puzivo_catalog_public?limit=1" >/dev/null

PUZIVO_TEST_JWT_SECRET="$secret" node workers/api/test/reads.supabase.mjs "$gateway_url" "$rest_url" "$auth_url" "$database"
