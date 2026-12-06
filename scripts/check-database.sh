#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
case "${1:-}" in
  blueprint|identity) suite="$1" ;;
  *) printf '%s\n' 'Usage: scripts/check-database.sh blueprint|identity' >&2; exit 2 ;;
esac

source scripts/supabase-test-images.sh
image="$(puzivo_test_image postgres)"
container="$(docker run --detach --rm --pull=never --network none \
  --env POSTGRES_HOST_AUTH_METHOD=trust --entrypoint docker-entrypoint.sh "$image" \
  postgres -c listen_addresses=)"
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT

database() {
  docker exec -i "$container" psql -XqAt -U postgres -v ON_ERROR_STOP=1 "$@"
}

dump_schema() {
  docker exec "$container" pg_dump -U postgres -d "$1" --schema=puzivo --schema=public \
    --schema=puzivo_rpc --schema-only --no-owner | sed -E '/^\\(un)?restrict /d'
}

restore_schema() {
  # pg_dump may add redundant grouping during a parse/dump cycle. PostgreSQL's
  # pretty printer normalizes CHECK expression grouping for the restore diff.
  dump_schema "$1" | sed -E '/^[[:space:]]*$/d; /^[[:space:]]+CONSTRAINT .* CHECK \(/d'
  database -d "$1" -c "SELECT conrelid::regclass, conname, pg_get_constraintdef(oid, true)
    FROM pg_constraint WHERE contype = 'c' AND connamespace = 'puzivo'::regnamespace ORDER BY conrelid::regclass::text, conname"
}

for ((attempt = 0; attempt < 30; attempt++)); do
  if docker exec "$container" sh -c 'case "$(cat /proc/1/comm)" in postgres|.postgres-wrapp) exit 0;; *) exit 1;; esac' &&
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

# The PostgreSQL-only fixture never starts GoTrue. The HTTP suite tests the
# provider migration independently against real Auth. Both disposable database
# paths need the Auth account-type column before privileged role tests run.
database -U supabase_auth_admin -d postgres -c 'ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS is_anonymous boolean NOT NULL DEFAULT false;'
docker cp supabase/tests/accounting/seed.sql "$container:/tmp/puzivo-ad-accounting-seed.sql"
database -c 'CREATE DATABASE puzivo_upgrade TEMPLATE postgres;'
for migration in supabase/migrations/*.sql; do
  database < "$migration"
done
for test_sql in supabase/tests/database/*.sql; do
  database < "$test_sql"
done

database -d puzivo_upgrade < supabase/migrations/20261204100000_identity.sql
database -d puzivo_upgrade <<'SQL'
INSERT INTO auth.users(id, email)
VALUES ('77777777-7777-4777-8777-777777777777', 'upgrade-fixture@example.test');
INSERT INTO puzivo.profiles (id, player_number, nickname)
OVERRIDING SYSTEM VALUE VALUES ('77777777-7777-4777-8777-777777777777', 700, 'Upgrade fixture');
INSERT INTO puzivo.installations (id, profile_id)
VALUES ('88888888-8888-4888-8888-888888888888', '77777777-7777-4777-8777-777777777777');
SQL

# Rehearse each additive migration on the populated upgrade path.
for migration in supabase/migrations/*.sql; do
  if [[ "$migration" == supabase/migrations/20261204100000_identity.sql ]]; then
    continue
  fi
  schema_before="$(dump_schema puzivo_upgrade)"
  sed 's/^COMMIT;$/ROLLBACK;/' "$migration" | database -d puzivo_upgrade
  schema_after="$(dump_schema puzivo_upgrade)"
  diff -u <(printf '%s\n' "$schema_before") <(printf '%s\n' "$schema_after")
  database -d puzivo_upgrade < "$migration"
  if [[ "$migration" == supabase/migrations/20261204110000_catalog_and_profile_reads.sql ]]; then
    database -d puzivo_upgrade <<'SQL'
INSERT INTO puzivo.catalog_revisions (asset_id, version, sha256, width, height, source_url, license_key, credit)
VALUES ('88888888-8888-4888-8888-888888888889', 1, repeat('a',64), 960, 1440, 'https://example.test/catalog', 'fixture', 'Upgrade fixture');
SQL
  fi
  if [[ "$migration" == supabase/migrations/20261204130000_official_discovery_and_results.sql ]]; then
    database -d puzivo_upgrade < supabase/tests/upgrade/accepted_score.sql
  fi
done
test "$(database -d puzivo_upgrade -c "SELECT state || ':' || width || ':' || height
  FROM puzivo.catalog_revisions WHERE asset_id = '88888888-8888-4888-8888-888888888889'")" = 'draft:960:1440'
test "$(database -d puzivo_upgrade -c "SELECT player_number || ':' || access_state
  FROM puzivo.profiles JOIN puzivo.installations ON profiles.id = installations.profile_id
  WHERE installations.id = '88888888-8888-4888-8888-888888888888'")" = '700:active'
test "$(database -d puzivo_upgrade -c "SELECT l.points_delta || ':' || t.points FROM puzivo.official_score_ledger AS l
  JOIN puzivo.official_score_totals AS t ON t.result_id = l.result_id
  WHERE l.event_id = 'af110000-0000-4000-8000-000000000005' AND l.event_type = 'award'")" = '612:612'
test "$(database -d puzivo_upgrade -c "SELECT h.country || ':' || p.locale FROM puzivo.ranking_country_history AS h
  JOIN puzivo.profiles AS p ON p.id = h.player_id
  WHERE h.player_id = '77777777-7777-4777-8777-777777777777' AND h.action = 'legacy'")" = 'AZ:en'
for test_sql in supabase/tests/database/*.sql; do
  database -d puzivo_upgrade < "$test_sql"
done

fresh_schema="$(dump_schema postgres)"
upgrade_schema="$(dump_schema puzivo_upgrade)"
diff -u <(printf '%s\n' "$fresh_schema") <(printf '%s\n' "$upgrade_schema")
printf '%s\n' 'Fresh and upgrade schema match. Existing identity, installation, catalog data and accepted scores were preserved.'

database -d puzivo_upgrade < supabase/tests/restore/seed.sql
archive=/tmp/puzivo-restore-fixture.dump
started=$SECONDS
docker exec "$container" sh -c 'umask 077; pg_dump -U postgres -d puzivo_upgrade --format=custom --file="$1"' sh "$archive"
database -c 'CREATE DATABASE puzivo_restore TEMPLATE template0;'
docker exec "$container" pg_restore -U supabase_admin -d puzivo_restore --single-transaction "$archive"
source_restore_schema="$(restore_schema puzivo_upgrade)"
target_restore_schema="$(restore_schema puzivo_restore)"
diff -u <(printf '%s\n' "$source_restore_schema") <(printf '%s\n' "$target_restore_schema")
database -d puzivo_restore < supabase/tests/restore/verify.sql
printf 'Disposable logical backup and verification passed in %s seconds.\n' "$((SECONDS - started))"

database -U supabase_admin -d postgres < supabase/tests/accounting/concurrency.sql
