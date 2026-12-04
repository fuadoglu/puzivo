#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
image="public.ecr.aws/supabase/postgres:17.11.0.018"
container="$(docker run --detach --rm --pull=never --network none \
  --env POSTGRES_HOST_AUTH_METHOD=trust --entrypoint docker-entrypoint.sh "$image" \
  postgres -c listen_addresses=)"
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT

for ((attempt = 0; attempt < 30; attempt++)); do
  if docker exec "$container" pg_isready -U postgres -q; then
    break
  fi
  sleep 1
done
docker exec "$container" psql -U postgres -v ON_ERROR_STOP=1 -c 'SHOW server_version;'
cat specs/database/core.sql specs/database/blueprint-check.sql |
  docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1
