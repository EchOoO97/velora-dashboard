#!/usr/bin/env bash
set -euo pipefail
# Never use a connection string, host database or production credentials.
[[ "${GITHUB_ACTIONS:-}" == true && "${CI:-}" == true ]]
[[ "${VELORA_PG17_SERVICE_ID:-}" =~ ^[a-f0-9]{64}$ ]]
[[ "${PGHOST:-}" == 127.0.0.1 && "${PGPORT:-}" == 5432 && "${PGUSER:-}" == postgres && "${PGDATABASE:-}" == postgres ]]
[[ "${PGPASSWORD:-}" == velora_ci_dummy_not_production ]]
[[ -z "${DATABASE_URL:-}${SUPABASE_ACCESS_TOKEN:-}${PGSERVICE:-}${PGHOSTADDR:-}" ]]
cid="$VELORA_PG17_SERVICE_ID"
[[ "$(docker inspect --format '{{.Config.Image}}' "$cid")" == postgres:17 ]]
[[ "$(docker inspect --format '{{.State.Running}}' "$cid")" == true ]]
pg() { docker exec -i "$cid" "$@"; }
[[ "$(pg psql -X -qAt -U postgres -d postgres -c "SELECT current_setting('server_version_num')::int/10000")" == 17 ]]
src=velora_ci_backup_source
dst=velora_ci_backup_restored
umask 077
tmp="$(mktemp -d)"
src_created=0
dst_created=0
cleanup() {
  rc=$?
  trap - EXIT
  if [[ "$dst_created" == 1 ]]; then pg dropdb -U postgres "$dst" >/dev/null || rc=1; fi
  if [[ "$src_created" == 1 ]]; then pg dropdb -U postgres "$src" >/dev/null || rc=1; fi
  rm -rf -- "$tmp"
  exit "$rc"
}
trap cleanup EXIT
# Clone the already-audited empty CI schema; never mutate the baseline DB.
pg createdb -U postgres -T postgres "$src"
src_created=1
pg psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$src" < backend/tests/backup-restore-fixture.sql
pg psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$src" < backend/tests/backup-restore-checks.sql >/dev/null
pg psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d "$src" < backend/tests/backup-restore-fingerprint.sql > "$tmp/before"
start=$SECONDS
pg pg_dump -U postgres -d "$src" --format=custom > "$tmp/backup.dump"
dump_seconds=$((SECONDS-start))
[[ -s "$tmp/backup.dump" ]]
pg createdb -U postgres -T template0 "$dst"
dst_created=1
start=$SECONDS
pg pg_restore -U postgres -d "$dst" --exit-on-error --single-transaction < "$tmp/backup.dump"
restore_seconds=$((SECONDS-start))
pg psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d "$dst" < backend/tests/backup-restore-fingerprint.sql > "$tmp/after"
# Exact synthetic table inventory, row counts and content digests, without logging them.
cmp -s "$tmp/before" "$tmp/after" || { echo 'Restored data mismatch'; exit 1; }
# Compare schema, policies, constraints, indexes, functions and grants. Strip only
# pg_dump's randomized psql restrict/unrestrict markers.
for db in "$src" "$dst"; do
  pg pg_dump -U postgres -d "$db" --schema-only | sed '/^\\restrict /d; /^\\unrestrict /d' > "$tmp/$db.schema"
done
cmp -s "$tmp/$src.schema" "$tmp/$dst.schema" || { echo 'Restored schema mismatch'; exit 1; }
pg psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$dst" < tests/security-access-audit.sql
pg psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$dst" < backend/tests/backup-restore-checks.sql >/dev/null
printf 'PASS: synthetic backup/restore, data, schema/grants, financial balances and two-owner isolation; dump=%ss restore=%ss\n' "$dump_seconds" "$restore_seconds"
