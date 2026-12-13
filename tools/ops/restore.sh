#!/usr/bin/env bash
set -euo pipefail
: "${PGDATABASE:?Specify a new restore database}" "${AUREX_BACKUP_KEY_FILE:?Provide mounted key file}"
[[ "$PGDATABASE" =~ ^aurex_restore_[a-z0-9_]+$ ]]
[[ "$(psql -XAt -v ON_ERROR_STOP=1 -c "select count(*) from pg_tables where schemaname not in ('pg_catalog','information_schema')")" == 0 ]]
[[ "$(sha256sum "${1:?Backup path required}")" == "$(cat "$1.sha256")" ]]
gpg --batch --pinentry-mode loopback --passphrase-file "$AUREX_BACKUP_KEY_FILE" --decrypt "$1" |
 pg_restore --single-transaction --exit-on-error --no-owner --no-acl --dbname="$PGDATABASE"
