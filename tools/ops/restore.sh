#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${PGDATABASE:?Specify a new restore database}" "${AUREX_BACKUP_KEY_FILE:?Provide mounted key file}"
source_file=${1:?Backup path required}
[[ "$PGDATABASE" =~ ^aurex_restore_[a-z0-9_]+$ ]]
[[ "$(psql -XAt -v ON_ERROR_STOP=1 -c 'select current_database()')" == "$PGDATABASE" ]]
[[ "$(psql -XAt -v ON_ERROR_STOP=1 -c "select count(*) from pg_tables where schemaname not in ('pg_catalog','information_schema')")" == 0 ]]
expected=$(awk 'NR==1{print $1}' "$source_file.sha256")
[[ "$expected" =~ ^[0-9a-f]{64}$ ]]
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp -- "$source_file" "$tmp/archive"
[[ "$(sha256sum < "$tmp/archive" | cut -d' ' -f1)" == "$expected" ]]
decrypt(){
 gpg --batch --no-symkey-cache --pinentry-mode loopback --passphrase-file "$AUREX_BACKUP_KEY_FILE" --decrypt "$tmp/archive"
}
# Check the entire encrypted stream before a database transaction can start.
decrypt | pg_restore --file=/dev/null --no-owner --no-acl
decrypt | pg_restore --single-transaction --exit-on-error --no-owner --no-acl --dbname="$PGDATABASE"
