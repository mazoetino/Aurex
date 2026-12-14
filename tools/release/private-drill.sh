#!/usr/bin/env bash
set -euo pipefail
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
cd_root="$PWD"
cd "$dir"
printf 'test fixture' > test.exe
hash=$(sha256sum test.exe | cut -d' ' -f1)
for k in owner other; do ssh-keygen -q -t ed25519 -N '' -f "$k"; done
check() { node "$cd_root/tools/release/private-windows.mjs" "$1" test.exe "$hash" "$2"; }
check sign owner
check verify owner.pub
if check verify other.pub 2>/dev/null || check sign owner 2>/dev/null; then exit 1; fi
echo changed >> test.exe
if check verify owner.pub 2>/dev/null; then exit 1; fi
hash=$(sha256sum test.exe | cut -d' ' -f1)
if check verify owner.pub 2>/dev/null; then exit 1; fi
echo 'Rejected wrong key, overwrite and changed files with original or altered hashes'
