#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 5 ] || [ "$#" -gt 6 ]; then
  echo 'Usage: verify-flatpak-distribution.sh STAGED_DIR APP_ID UPDATE_URL KEY_FINGERPRINT COMMIT [--test-loopback]' >&2
  exit 2
fi
staged=$1
app_id=$2
url=$3
key=$4
commit=$5
mode=${6:-}
if [ -n "$mode" ] && [ "$mode" != '--test-loopback' ]; then
  echo 'Unknown option' >&2; exit 2
fi
if [[ ! "$app_id" =~ ^[A-Za-z][A-Za-z0-9_]*([.][A-Za-z][A-Za-z0-9_-]*){2,}$ ]] || [ "${#app_id}" -gt 255 ] || [[ ! "$commit" =~ ^[a-f0-9]{64}$ ]]; then
  echo 'Invalid app ID or commit' >&2; exit 2
fi
if [[ ! "$key" =~ ^[A-Fa-f0-9]{40}$ ]] && [[ ! "$key" =~ ^[A-Fa-f0-9]{64}$ ]]; then
  echo 'Invalid signing fingerprint' >&2; exit 2
fi
if [ "$mode" = '--test-loopback' ]; then
  test "$app_id" = dev.onyxia.Devtools.Experiment || { echo 'Loopback mode is restricted to the experimental app' >&2; exit 2; }
else
  test "$app_id" != dev.onyxia.Devtools.Experiment || { echo 'Experimental app is not a production release' >&2; exit 2; }
fi
python3 - "$url" "$mode" <<'PY'
import sys
from urllib.parse import urlsplit
url, mode = sys.argv[1:]
try:
    parsed = urlsplit(url)
    valid = (parsed.hostname and not parsed.username and not parsed.password and
             not parsed.query and not parsed.fragment and parsed.port != 0 and
             not any(c.isspace() for c in url))
    valid = valid and ((parsed.scheme == 'http' and parsed.hostname == '127.0.0.1') if mode else parsed.scheme == 'https')
except ValueError:
    valid = False
if not valid:
    raise SystemExit('Invalid update URL')
PY
for file in app.flatpak public.gpg; do
  if [ ! -f "$staged/$file" ] || [ -L "$staged/$file" ]; then
    echo 'Staged bundle and public key must be regular files' >&2; exit 2
  fi
done
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
export GNUPGHOME="$work/gpg"
mkdir -m 700 "$GNUPGHOME"
gpg --batch --import "$staged/public.gpg" >/dev/null 2>&1
keys="$(gpg --batch --with-colons --list-keys)"
test "$(awk -F: '$1 == "pub" { n++ } END { print n+0 }' <<< "$keys")" = 1
awk -F: '$1 == "fpr" { print $10 }' <<< "$keys" | grep -Fx -- "${key^^}" >/dev/null
test -z "$(gpg --batch --with-colons --list-secret-keys | awk -F: '$1 == "sec" { print $1 }')"
ref="app/$app_id/x86_64/master"
ostree --repo="$work/bundle-repo" init --mode=archive
flatpak build-import-bundle "$work/bundle-repo" "$staged/app.flatpak"
test "$(ostree --repo="$work/bundle-repo" refs)" = "$ref"
test "$(ostree --repo="$work/bundle-repo" rev-parse "$ref")" = "$commit"
local_url="$(python3 - "$work/bundle-repo" <<'PY'
from pathlib import Path
import sys
print(Path(sys.argv[1]).resolve().as_uri())
PY
)"
ostree --repo="$work/verify-local" init --mode=archive
ostree --repo="$work/verify-local" remote add --set=gpg-verify=true --gpg-import="$staged/public.gpg" local "$local_url"
ostree --repo="$work/verify-local" pull --untrusted --commit-metadata-only local "$ref@$commit"
export FLATPAK_USER_DIR="$work/flatpak"
flatpak --user remote-add --gpg-import="$staged/public.gpg" release "$url"
test "$(flatpak --user remote-info --show-commit release "$app_id")" = "$commit"
ostree --repo="$work/verify-hosted" init --mode=archive
ostree --repo="$work/verify-hosted" remote add --set=gpg-verify=true --gpg-import="$staged/public.gpg" hosted "$url"
ostree --repo="$work/verify-hosted" pull --untrusted --commit-metadata-only hosted "$ref@$commit"
