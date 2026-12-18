#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 7 ] || [ "$#" -gt 8 ]; then
  echo 'Usage: stage-flatpak-update.sh PREVIOUS_DIR BUNDLE OUTPUT_DIR APP_ID BRANCH UPDATE_URL KEY_FINGERPRINT [--test-loopback]' >&2
  exit 2
fi
previous=$1
bundle=$2
output=$3
app_id=$4
branch=$5
url=$6
key=$7
mode=${8:-}
script_dir="$(cd "$(dirname "$0")" && pwd)"

if [[ ! "$key" =~ ^[A-Fa-f0-9]{40}$ ]] && [[ ! "$key" =~ ^[A-Fa-f0-9]{64}$ ]]; then
  echo 'Signing key must be a full fingerprint' >&2
  exit 2
fi
if [ ! -d "$previous/repo" ] || [ ! -f "$previous/public.gpg" ] || [ ! -f "$previous/update-url.txt" ]; then
  echo 'Previous staged repository, public key, and update URL are required' >&2
  exit 2
fi
if [ -e "$output" ] || [ -L "$output" ]; then
  echo 'Output directory must not already exist' >&2
  exit 2
fi
python3 - "$previous" "$output" <<'PY'
from pathlib import Path
import sys

previous, output = (Path(p).resolve() for p in sys.argv[1:])
if previous == output or previous in output.parents:
    raise SystemExit('Output directory must be outside the previous staging directory')
PY
if [ "$(cat "$previous/update-url.txt")" != "$url" ]; then
  echo 'Update URL must match the previous release' >&2
  exit 2
fi
: "${GNUPGHOME:?GNUPGHOME must point to the signing keyring}"
if ! cmp -s <(gpg --batch --export "$key") "$previous/public.gpg"; then
  echo 'Signing key must match the previous release' >&2
  exit 2
fi
mkdir -m 700 "$output"
args=("$bundle" "$output/candidate" "$app_id" "$branch" "$url" "$key")
if [ -n "$mode" ]; then args+=("$mode"); fi
"$script_dir/prepare-flatpak-repository.sh" "${args[@]}"
ref="app/$app_id/x86_64/$branch"
before="$(ostree --repo="$previous/repo" rev-parse "$ref")"
after="$(ostree --repo="$output/candidate/repo" rev-parse "$ref")"
if [ "$before" = "$after" ]; then
  echo 'Update must contain a new app commit' >&2
  exit 1
fi
previous_url="$(python3 - "$previous/repo" <<'PY'
from pathlib import Path
import sys
print(Path(sys.argv[1]).resolve().as_uri())
PY
)"
ostree --repo="$output/verify" init --mode=archive
ostree --repo="$output/verify" remote add --set=gpg-verify=true --gpg-import="$previous/public.gpg" previous "$previous_url"
ostree --repo="$output/verify" pull --untrusted --commit-metadata-only previous "$ref@$before"
cp -a "$previous/repo" "$output/repo"
flatpak build-import-bundle "$output/repo" "$output/candidate/app.flatpak"
test "$(ostree --repo="$output/repo" rev-parse "$ref")" = "$after"
flatpak build-sign --gpg-sign="$key" --gpg-homedir="$GNUPGHOME" "$output/repo" "$app_id" "$branch"
flatpak build-update-repo --gpg-sign="$key" --gpg-homedir="$GNUPGHOME" "$output/repo"
cp "$output/candidate/app.flatpak" "$output/app.flatpak"
cp "$output/candidate/public.gpg" "$output/public.gpg"
printf '%s\n' "$url" > "$output/update-url.txt"
