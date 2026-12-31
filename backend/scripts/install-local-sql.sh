#!/usr/bin/env bash
# Fresh, LOCAL-ONLY Velora SQL schema install. Do not run against cloud projects.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
command -v docker >/dev/null || { echo "Docker is required for local Supabase" >&2; exit 2; }
command -v node >/dev/null || { echo "Node.js is required to order SQL function dependencies" >&2; exit 2; }

# Never allow an arbitrary database URL, container name, or remote project ref.
local_name="supabase_db_velora-portable-local"
mapfile -t matches < <(docker ps --format '{{.Names}}' | grep -x "$local_name" || true)
if [[ "${#matches[@]}" -ne 1 ]]; then
  echo "Refusing SQL install: the expected LOCAL Supabase database container is not running." >&2
  exit 2
fi
if [[ -n "${DATABASE_URL:-}" || -n "${SUPABASE_ACCESS_TOKEN:-}" ]]; then
  echo "Refusing install while cloud database credentials or project tokens are in the environment." >&2
  exit 2
fi
existing="$(docker exec -i "$local_name" psql -U postgres -d postgres -Atc "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='stores' AND c.relkind='r';")"
if [[ "$existing" != '0' ]]; then
  echo "Refusing install: a Velora stores table already exists. Use a new disposable local database." >&2
  exit 2
fi

function apply() {
  printf 'Applying %s to isolated local Supabase...\n' "$1"
  docker exec -i "$local_name" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 < "$1"
}
temp="$(mktemp)"
trap 'rm -f "$temp"' EXIT
# Fail before writing any schema if source assembly or test syntax is invalid.
node backend/scripts/assemble-functions.mjs > "$temp"
for test_file in backend/tests/*.mjs; do
  node --check "$test_file"
done
apply backend/sql/01_tables.sql
apply "$temp"
for sql in backend/sql/03_constraints.sql backend/sql/04_indexes.sql backend/sql/05_triggers.sql backend/sql/06_rls.sql backend/sql/07_rls_policies.sql backend/sql/08_grants.sql backend/sql/09_storage.sql; do
  apply "$sql"
done
apply backend/tests/supabase_security_smoke.sql
echo 'PASS: complete Velora SQL schema installed and verified in an isolated local Supabase database.'
