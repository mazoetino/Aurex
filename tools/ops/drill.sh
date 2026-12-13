#!/usr/bin/env bash
set -euo pipefail
[[ "${CI:-}" == true && "$PGHOST" == 127.0.0.1 && "$PGDATABASE" == postgres ]]
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
export AUREX_BACKUP_KEY_FILE="$dir/key" GNUPGHOME="$dir"
openssl rand -hex 32 > "$dir/key"
snapshot(){
  for table in users tasks audit_events conversations messages executor_controls; do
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
echo 'Database drill verified six tables and rejected nonempty restore'
