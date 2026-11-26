#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
[[ $EUID -eq 0 ]] || { echo 'Run with sudo.'; exit 1; }
bundle_dir=$(cd -- "$(dirname -- "$0")" && pwd)
test -s "$bundle_dir/assets.json"
test -s /var/lib/tfm/public/index.html
backup_dir="/root/tfm-before-cookie-$(date +%Y%m%d-%H%M%S)"
install -d -m 700 "$backup_dir"
find /var/lib/tfm/public -type f -name '*.html' -printf '%P\0' > "$backup_dir/html-files"
tar -C /var/lib/tfm/public --null -T "$backup_dir/html-files" -czf "$backup_dir/html.tar.gz"
rollback() {
    trap - ERR
    systemctl stop tfm-blog || true
    tar -C /var/lib/tfm/public -xzf "$backup_dir/html.tar.gz"
    systemctl start tfm-blog
    echo "Previous page templates restored. Backup: $backup_dir"
    exit 1
}
trap rollback ERR
systemctl stop tfm-blog
find "$bundle_dir/assets" -maxdepth 1 -type f \( -name '*.js' -o -name '*.css' \) -exec install -m 644 -o root -g root -t /var/lib/tfm/public/assets {} +
/usr/local/bin/node "$bundle_dir/patch-pages.mjs" "$bundle_dir/assets.json"
systemctl start tfm-blog
for attempt in {1..20}; do
    if curl --fail --silent http://127.0.0.1:8484/blog/admin/api/session > /dev/null; then break; fi
    sleep 1
done
curl --fail --silent http://127.0.0.1:8484/blog/admin/api/session > /dev/null
trap - ERR
echo 'Cookie notice and privacy section installed; analytics counter remains disconnected.'
echo "Previous pages: $backup_dir"
