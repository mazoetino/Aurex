#!/usr/bin/env bash
set -euo pipefail
[[ "${CI:-}" == true && "$PGHOST" == 127.0.0.1 && "$PGDATABASE" == postgres ]]
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
export AUREX_BACKUP_KEY_FILE="$dir/key" GNUPGHOME="$dir"
openssl rand -hex 32 > "$dir/key"
psql -X -v ON_ERROR_STOP=1 <<'SQL'
WITH fixture AS (INSERT INTO users(name) VALUES ('synthetic recovery owner') RETURNING id)
INSERT INTO knowledge("ownerId",category,topic,content,provenance,"expiresAt")
SELECT id,'personal','recovery fixture','synthetic value','owner',now()+interval '1 day' FROM fixture;
SQL
snapshot(){
  for table in users tasks audit_events conversations messages executor_controls knowledge drizzle.__drizzle_migrations; do
    echo "$table"
    psql -XAt -v ON_ERROR_STOP=1 -c "select row_to_json(t) from $table t order by row_to_json(t)::text collate \"C\""
  done | sha256sum
}
before=$(snapshot)
bash tools/ops/backup.sh "$dir/test.gpg"
export PGDATABASE=aurex_restore_ci
createdb "$PGDATABASE"
bash tools/ops/restore.sh "$dir/test.gpg"
[[ "$before" == "$(snapshot)" ]]
if bash tools/ops/restore.sh "$dir/test.gpg"; then exit 1; fi
echo 'Database drill verified seven tables and migration history and rejected nonempty restore'
