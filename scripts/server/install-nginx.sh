#!/usr/bin/env bash
set -euo pipefail

host=pacs.auto-lang.cn
site=/home/visus/auto-pacs
acme_home=/home/visus/.acme.sh
acme_dir="$acme_home/${host}_ecc"
vhost=/etc/nginx/sites-available/auto-pacs.conf
enabled=/etc/nginx/sites-enabled/auto-pacs.conf
cert="/etc/nginx/ssl/$host.cer"
key="/etc/nginx/ssl/$host.key"
marker='# AutoPacs managed virtual host'

[[ $EUID == 0 ]] || { printf 'Run this installer with sudo.\n' >&2; exit 1; }
[[ -s "$site/current/index.html" && -d "$site/acme" ]]
if [[ -e "$vhost" ]] && ! grep -Fxq "$marker" "$vhost"; then
    printf 'Existing virtual host is not managed by this installer: %s\n' "$vhost" >&2
    exit 1
fi
if [[ -e "$enabled" || -L "$enabled" ]]; then
    [[ -L "$enabled" && "$(readlink "$enabled")" == "$vhost" ]] || {
        printf 'Unexpected enabled virtual host: %s\n' "$enabled" >&2
        exit 1
    }
fi

site_locations() {
    cat <<EOF
    root $site/current;
    index index.html;
    location / {
        try_files \$uri \$uri/ =404;
    }
    location ^~ /v1/ {
        add_header Cache-Control "no-cache" always;
        try_files \$uri =404;
    }
EOF
}

write_http() {
    printf '%s\n' "$marker"
    cat <<EOF
server {
    listen 80;
    server_name $host;
    location ^~ /.well-known/acme-challenge/ {
        root $site/acme;
        try_files \$uri =404;
    }
EOF
    if [[ "$1" == https ]]; then
        printf '    location / { return 301 https://%s$request_uri; }\n' "$host"
    else
        site_locations
    fi
    printf '}\n'
}

write_https() {
    write_http https
    cat <<EOF
server {
    listen 443 ssl http2;
    server_name $host;
    ssl_certificate $cert;
    ssl_certificate_key $key;
EOF
    site_locations
    printf '}\n'
}

activate_vhost() {
    local file previous had_link=0
    file=$(mktemp /etc/nginx/sites-available/.auto-pacs.XXXXXX)
    previous=$(mktemp /etc/nginx/sites-available/.auto-pacs-backup.XXXXXX)
    if [[ -f "$vhost" ]]; then cp -- "$vhost" "$previous"; fi
    if [[ -L "$enabled" ]]; then had_link=1; fi
    "$@" > "$file"
    chmod 0644 "$file"
    mv -T -- "$file" "$vhost"
    if [[ $had_link == 0 ]]; then ln -s -- "$vhost" "$enabled"; fi
    if ! nginx -t || ! systemctl reload nginx; then
        if [[ -s "$previous" ]]; then
            chmod 0644 "$previous"
            mv -T -- "$previous" "$vhost"
        else
            if [[ $had_link == 0 ]]; then rm -f -- "$enabled"; fi
            rm -f -- "$vhost"
        fi
        rm -f -- "$previous"
        nginx -t && systemctl reload nginx || true
        return 1
    fi
    rm -f -- "$previous"
}

if [[ ! -s "$cert" || ! -s "$key" ]]; then
    activate_vhost write_http http
fi
if [[ "${1:-}" == --http-only ]]; then exit 0; fi
if [[ ! -s "$acme_dir/fullchain.cer" || ! -s "$acme_dir/$host.key" ]] ||
    ! openssl x509 -in "$acme_dir/fullchain.cer" -checkend 1209600 -noout; then
    runuser -u visus -- env HOME=/home/visus "$acme_home/acme.sh" --home "$acme_home" \
        --server letsencrypt --issue -d "$host" --webroot "$site/acme" --keylength ec-256
fi
openssl x509 -in "$acme_dir/fullchain.cer" -noout -checkhost "$host" |
    grep -Fx "Hostname $host does match certificate"
install -o root -g root -m 0644 "$acme_dir/fullchain.cer" "$cert"
install -o root -g root -m 0600 "$acme_dir/$host.key" "$key"
activate_vhost write_https
printf 'AutoPacs is served at https://%s/\n' "$host"
