#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${PGDATABASE:?Specify the AUREX database}" "${AUREX_BACKUP_KEY_FILE:?Provide mounted key file}"
dest=${1:?Destination required}
[[ "$PGDATABASE" == aurex || ("${CI:-}" == true && "$PGHOST" == 127.0.0.1 && "$PGDATABASE" == postgres) ]]
[[ -f "$AUREX_BACKUP_KEY_FILE" && ! -e "$dest" && ! -e "$dest.sha256" ]]
[[ "$(head -n 1 "$AUREX_BACKUP_KEY_FILE" | tr -d '\r\n' | wc -c)" -ge 32 ]]
[[ "$(psql -XAt -v ON_ERROR_STOP=1 -c 'select current_database()')" == "$PGDATABASE" ]]
tmp=$(mktemp -d "$(dirname "$dest")/.aurex.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT
pg_dump --format=custom --no-owner --no-acl |
  gpg --batch --no-symkey-cache --pinentry-mode loopback --passphrase-file "$AUREX_BACKUP_KEY_FILE" \
      --symmetric --cipher-algo AES256 --output "$tmp/backup.gpg"
gpg --batch --no-symkey-cache --pinentry-mode loopback --passphrase-file "$AUREX_BACKUP_KEY_FILE" --decrypt "$tmp/backup.gpg" |
 pg_restore --file=/dev/null --no-owner --no-acl
sha256sum < "$tmp/backup.gpg" | cut -d' ' -f1 > "$tmp/checksum"
ln -T "$tmp/backup.gpg" "$dest"
ln -T "$tmp/checksum" "$dest.sha256"
