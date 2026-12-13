#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${PGDATABASE:?Set dedicated AUREX database name}" "${AUREX_BACKUP_KEY_FILE:?Provide mounted key file}"
[[ -s "$AUREX_BACKUP_KEY_FILE" && ! -e "${1:?Destination required}" ]]
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
pg_dump --format=custom --no-owner --no-acl |
  gpg --batch --pinentry-mode loopback --passphrase-file "$AUREX_BACKUP_KEY_FILE" \
      --symmetric --cipher-algo AES256 --output "$tmp/backup.gpg"
( set -C; cat "$tmp/backup.gpg" > "$1" )
sha256sum "$1" > "$1.sha256"
