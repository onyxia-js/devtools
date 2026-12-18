#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 6 ] || [ "$#" -gt 7 ]; then
  echo 'Usage: prepare-flatpak-repository.sh BUNDLE OUTPUT_DIR APP_ID BRANCH UPDATE_URL KEY_FINGERPRINT [--test-loopback]' >&2
  exit 2
fi
bundle=$1
output=$2
app_id=$3
branch=$4
update_url=$5
key=$6
mode=${7:-}

if [ -n "$mode" ] && [ "$mode" != '--test-loopback' ]; then
  echo 'Unknown option' >&2
  exit 2
fi
if [[ ! "$app_id" =~ ^[A-Za-z][A-Za-z0-9_]*([.][A-Za-z][A-Za-z0-9_-]*){2,}$ ]] || [[ ! "$branch" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]]; then
  echo 'Invalid Flatpak app ID or branch' >&2
  exit 2
fi
if [[ ! "$key" =~ ^[A-Fa-f0-9]{40}$ ]] && [[ ! "$key" =~ ^[A-Fa-f0-9]{64}$ ]]; then
  echo 'Signing key must be a full fingerprint' >&2
  exit 2
fi
if [ "$mode" = '--test-loopback' ]; then
  test "$app_id" = 'dev.onyxia.Devtools.Experiment' || { echo 'Loopback mode is restricted to the experimental app' >&2; exit 2; }
else
  test "$app_id" != 'dev.onyxia.Devtools.Experiment' || { echo 'The experimental identity cannot be staged for production' >&2; exit 2; }
fi
python3 - "$update_url" "$mode" <<'PY'
import sys
from urllib.parse import urlsplit

url, mode = sys.argv[1:]
try:
    parsed = urlsplit(url)
    valid = (parsed.hostname and not parsed.username and not parsed.password and
             not parsed.query and not parsed.fragment and parsed.port != 0 and
             not any(c.isspace() for c in url))
    if mode == '--test-loopback':
        valid = valid and parsed.scheme == 'http' and parsed.hostname == '127.0.0.1'
    else:
        valid = valid and parsed.scheme == 'https'
except ValueError:
    valid = False
if not valid:
    raise SystemExit('Invalid update URL')
PY
if [ ! -f "$bundle" ] || [ -L "$bundle" ]; then
  echo 'Bundle must be a regular file' >&2
  exit 2
fi
if [ -e "$output" ] || [ -L "$output" ]; then
  echo 'Output directory must not already exist' >&2
  exit 2
fi
: "${GNUPGHOME:?GNUPGHOME must point to the signing keyring}"
mkdir -m 700 "$output"
printf '%s\n' "$update_url" > "$output/update-url.txt"
repo="$output/repo"
ostree --repo="$repo" init --mode=archive
flatpak build-import-bundle "$repo" "$bundle"
ref="app/$app_id/x86_64/$branch"
refs="$(ostree --repo="$repo" refs)"
if [ "$refs" != "$ref" ]; then
  echo 'Bundle reference does not match the requested app, architecture, and branch' >&2
  exit 1
fi
gpg --batch --export "$key" > "$output/public.gpg"
test -s "$output/public.gpg"
flatpak build-sign --gpg-sign="$key" --gpg-homedir="$GNUPGHOME" "$repo" "$app_id" "$branch"
flatpak build-update-repo --gpg-sign="$key" --gpg-homedir="$GNUPGHOME" "$repo"
flatpak build-bundle --repo-url="$update_url" --gpg-keys="$output/public.gpg" \
  "$repo" "$output/app.flatpak" "$app_id" "$branch"
