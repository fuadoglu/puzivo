#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
case "${1:-}" in
  blueprint|identity) suite="$1" ;;
  *) printf '%s\n' 'Usage: scripts/check-database.sh blueprint|identity' >&2; exit 2 ;;
esac

image="public.ecr.aws/supabase/postgres@sha256:7c31363a3f7434ff14945f1b8a4880e6eca8b362e197e88b87c476c77aa3cf8c"
container="$(docker run --detach --rm --pull=missing --network none \
  --env POSTGRES_HOST_AUTH_METHOD=trust --entrypoint docker-entrypoint.sh "$image" \
  postgres -c listen_addresses=)"
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT

database() {
  docker exec -i "$container" psql -XqAt -U postgres -v ON_ERROR_STOP=1 "$@"
}

for ((attempt = 0; attempt < 30; attempt++)); do
  if docker exec "$container" sh -c 'test "$(cat /proc/1/comm)" = postgres' &&
    docker exec "$container" pg_isready -U postgres -q &&
    test "$(database -c "SELECT to_regclass('auth.users') IS NOT NULL" 2>/dev/null)" = t; then
    break
  fi
  sleep 1
done
database -c 'SHOW server_version;'

if [[ "$suite" == blueprint ]]; then
  cat specs/database/core.sql specs/database/blueprint-check.sql | database
  printf '%s\n' 'Blueprint integrity and deny-by-default checks passed.'
  exit
fi

database -c 'CREATE DATABASE puzivo_upgrade TEMPLATE postgres;'
for migration in supabase/migrations/*.sql; do
  database < "$migration"
done
database < supabase/tests/database/identity_test.sql

database -d puzivo_upgrade < supabase/migrations/20261204100000_identity.sql
database -d puzivo_upgrade <<'SQL'
INSERT INTO auth.users(id, email)
VALUES ('77777777-7777-4777-8777-777777777777', 'upgrade-fixture@example.test');
INSERT INTO puzivo.profiles (id, player_number, nickname)
OVERRIDING SYSTEM VALUE VALUES ('77777777-7777-4777-8777-777777777777', 700, 'Upgrade fixture');
INSERT INTO puzivo.installations (id, profile_id)
VALUES ('88888888-8888-4888-8888-888888888888', '77777777-7777-4777-8777-777777777777');
SQL

# Rehearse rolling back the in-flight additive migration on existing local data.
sed 's/^COMMIT;$/ROLLBACK;/' supabase/migrations/20261204100500_account_lifecycle.sql | database -d puzivo_upgrade
test "$(database -d puzivo_upgrade -c "SELECT to_regclass('puzivo.account_deletions') IS NULL")" = t
for migration in supabase/migrations/*.sql; do
  if [[ "$migration" != supabase/migrations/20261204100000_identity.sql ]]; then
    database -d puzivo_upgrade < "$migration"
  fi
done
test "$(database -d puzivo_upgrade -c "SELECT player_number || ':' || access_state
  FROM puzivo.profiles JOIN puzivo.installations ON profiles.id = installations.profile_id
  WHERE installations.id = '88888888-8888-4888-8888-888888888888'")" = '700:active'
database -d puzivo_upgrade < supabase/tests/database/identity_test.sql

dump_schema() {
  docker exec "$container" pg_dump -U postgres -d "$1" --schema=puzivo \
    --schema-only --no-owner | sed -E '/^\\(un)?restrict /d'
}
fresh_schema="$(dump_schema postgres)"
upgrade_schema="$(dump_schema puzivo_upgrade)"
diff -u <(printf '%s\n' "$fresh_schema") <(printf '%s\n' "$upgrade_schema")
printf '%s\n' 'Fresh and upgrade schema match. Existing identity and installation were preserved.'
