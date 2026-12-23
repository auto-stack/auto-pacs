#!/usr/bin/env bash
set -euo pipefail

site="$HOME/auto-pacs"
id=${1:?usage: activate-site.sh <sha256>}
[[ "$id" =~ ^[0-9a-f]{64}$ ]]
archive="$site/incoming/$id.tar.gz"
release="$site/releases/$id"
[[ "$(sha256sum "$archive" | cut -d' ' -f1)" == "$id" ]]
if [[ -e "$site/current" && ! -L "$site/current" ]]; then
    printf 'Unexpected non-link path: %s\n' "$site/current" >&2
    exit 1
fi

mkdir -p "$site/releases" "$site/acme"
chmod 0755 "$site" "$site/releases" "$site/acme"
if [[ ! -d "$release" ]]; then
    staging=$(mktemp -d "$site/releases/.$id.XXXXXX")
    chmod 0755 "$staging"
    tar --extract --gzip --file "$archive" --directory "$staging" --no-same-owner --no-same-permissions
    if [[ ! -s "$staging/v1/preview/index.json" && -s "$site/current/v1/preview/index.json" ]]; then
        mkdir -p "$staging/v1/preview"
        cp -p "$site/current/v1/preview/index.json" "$staging/v1/preview/index.json"
    fi
    [[ -s "$staging/index.html" && -s "$staging/v1/stable/index.json" ]]
    mv -T -- "$staging" "$release"
fi
[[ -s "$release/index.html" && -s "$release/v1/stable/index.json" ]]
link="$site/.current.$$.tmp"
ln -s -- "$release" "$link"
mv -Tf -- "$link" "$site/current"
rm -f -- "$archive"
printf 'AutoPacs active release: %s\n' "$id"
