#!/usr/bin/env bash
# Sign exactly one ARM64 release. Secrets are passed via the environment.
set -euo pipefail
umask 077
input=${1:?unsigned APK required}
tag=${2:?release tag required}
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || exit 2
version=${tag#v}
name="Rollcall-$version-arm64.apk"
expected=92d7d53879589e7661cd7b5a45753555b09295a418a28b3bf53a1f0d72a93c36
tools="${ANDROID_HOME:?}/build-tools/36.0.0"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
metadata=$("$tools/aapt" dump badging "$input")
grep -Fq "package: name='app.rollcall.student'" <<<"$metadata"
grep -Fq "versionName='$version'" <<<"$metadata"
grep -Eq "^native-code: 'arm64-v8a' *$" <<<"$metadata"
permissions=$("$tools/aapt" dump permissions "$input")
for permission in INTERNET ACCESS_NETWORK_STATE RECEIVE_BOOT_COMPLETED; do
  if ! grep -Fq "uses-permission: name='android.permission.$permission'" <<<"$permissions"; then
    echo "Missing required update permission: $permission" >&2
    exit 1
  fi
done
if grep -q '^application-debuggable' <<<"$metadata"; then
  echo "Refusing to sign a debug build" >&2
  exit 1
fi
"$tools/zipalign" -P 16 -f 4 "$input" "$work/aligned.apk"
"$tools/apksigner" sign --ks "${ROLLCALL_KEY_FILE:?}" --ks-key-alias rollcall \
  --ks-pass env:ROLLCALL_STORE_PASSWORD --out "$work/$name" "$work/aligned.apk"
"$tools/zipalign" -c -P 16 4 "$work/$name"
"$tools/apksigner" verify --print-certs "$work/$name" > "$work/cert"
grep -Fx "Signer #1 certificate SHA-256 digest: $expected" "$work/cert"
mkdir -p dist
cp "$work/$name" "dist/$name"
cd dist
shasum -a 256 "$name" > "$name.sha256"
shasum -a 256 -c "$name.sha256"
