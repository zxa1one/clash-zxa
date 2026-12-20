#!/bin/bash
# Build an isolated, pinned stable core. Leave prepare.mjs outputs untouched.
set -euo pipefail
cd "$(dirname "$0")/../.."
root="$PWD"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
archive="$work/source.tgz"
if [[ -n ${ZXA_MIHOMO_ARCHIVE:-} ]]; then
  cp "$ZXA_MIHOMO_ARCHIVE" "$archive"
else
  curl --fail --location --retry 2 --max-time 120 \
    https://codeload.github.com/MetaCubeX/mihomo/tar.gz/refs/tags/v1.19.34 -o "$archive"
fi
echo "e3284a44f1052f1c454c90d418faa244516c2470bf232b455ea18fc4f5fa6028  $archive" | shasum -a 256 -c -
tar -xzf "$archive" -C "$work"
cd "$work/mihomo-1.19.34"
git apply --check "$root/scripts/stability/mihomo-v1.19.34.patch"
git apply "$root/scripts/stability/mihomo-v1.19.34.patch"
go test -race -count=1 -tags with_gvisor ./adapter/outbound ./adapter/outboundgroup ./tunnel
CGO_ENABLED=0 go build -tags with_gvisor -trimpath \
  -ldflags '-s -w -buildid= -X github.com/metacubex/mihomo/constant.Version=v1.19.34-zxa.2.6.0 -X github.com/metacubex/mihomo/constant.BuildTime=2026-12-20' \
  -o "$work/mihomo" .
"$work/mihomo" -v
python3 "$root/scripts/stability/loopback.py" "$work/mihomo"
mkdir -p "$root/dist/stability"
install -m 755 "$work/mihomo" "$root/dist/stability/mihomo"
