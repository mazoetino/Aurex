#!/usr/bin/env bash
set -euo pipefail
[[ "$CI" == true && "$GITHUB_ACTIONS" == true ]]
umask 077
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
export AUREX_FIXTURE_PASSWORD=$(openssl rand -hex 32)
keytool -genkeypair -keystore "$dir/key.p12" -storepass:env AUREX_FIXTURE_PASSWORD -alias fixture -keyalg RSA -keysize 2048 -validity 1 -dname 'CN=AUREX disposable fixture'
pin=$(keytool -exportcert -keystore "$dir/key.p12" -storepass:env AUREX_FIXTURE_PASSWORD -alias fixture | sha256sum | cut -d' ' -f1)
apk=clients/android/app/build/outputs/apk/release/app-release-unsigned.apk
hash=$(sha256sum "$apk" | cut -d' ' -f1)
if node tools/release/sign-android.mjs "$apk" "$hash" "$dir/key.p12" fixture "$(openssl rand -hex 32)" "$dir/wrong.apk" 2>/dev/null; then exit 1; fi
[[ ! -e "$dir/wrong.apk" ]]
export AUREX_APKSIGNER_JAR="$(dirname "$(command -v apksigner)")/lib/apksigner.jar"
node tools/release/sign-android.mjs "$apk" "$hash" "$dir/key.p12" fixture "$pin" "$dir/test.apk"
(cd "$(dirname "$apk")" && sha256sum app-release-unsigned.apk > SHA256SUMS)
echo 'Android release signature and signer mismatch rejection verified with ephemeral key'

export LOCALAPPDATA="$dir/profile"
node tools/release/owner-android.mjs "$apk" "$hash" "$dir/local.apk"
node tools/release/owner-android.mjs "$apk" "$hash" "$dir/update.apk"
cmp <(apksigner verify --print-certs "$dir/local.apk") <(apksigner verify --print-certs "$dir/update.apk")
echo "Owner setup and signing identity reuse verified with disposable key"
