#!/usr/bin/env bash
# Run once from the uploaded update directory: sudo bash ./install.sh
set -Eeuo pipefail
umask 077
[[ $EUID -eq 0 ]] || { echo 'Run with sudo.'; exit 1; }
bundle_dir=$(cd -- "$(dirname -- "$0")" && pwd)
test -s "$bundle_dir/mail.env"
test -s "$bundle_dir/app/server/leads.mjs"
test -x /usr/lib/systemd/systemd-socket-proxyd
test -s /etc/tfm/site.env
test -d /var/lib/tfm/private/blog/posts
backup_dir="/root/tfm-before-mail-$(date +%Y%m%d-%H%M%S)"
install -d -m 700 "$backup_dir"
paths=(srv/tfm/app etc/nginx/conf.d/tfm-http.conf etc/nginx/sites-available/tyumen-factory.ru var/lib/tfm/public)
optional=(etc/tfm/mail.env etc/systemd/system/tfm-blog.service.d/mail.conf etc/systemd/system/tfm-smtp.socket etc/systemd/system/tfm-smtp.service)
for item in "${optional[@]}"; do
    if [[ -e /$item ]]; then paths+=("$item"); else printf '%s\n' "$item" >> "$backup_dir/previously-absent"; fi
done
tar -C / -czf "$backup_dir/before.tar.gz" "${paths[@]}"
rollback() {
    trap - ERR
    echo 'Update failed; restoring previous files.'
    systemctl stop tfm-blog tfm-smtp.socket tfm-smtp.service 2>/dev/null || true
    tar -C / -xzf "$backup_dir/before.tar.gz"
    if [[ -f "$backup_dir/previously-absent" ]]; then
        while IFS= read -r item; do rm -f -- "/$item"; done < "$backup_dir/previously-absent"
    fi
    systemctl daemon-reload
    systemctl start tfm-blog
    nginx -t && systemctl reload nginx
    echo "Previous version restored. Backup: $backup_dir"
    exit 1
}
trap rollback ERR
systemctl stop tfm-blog
install -m 644 "$bundle_dir/app/server/admin.mjs" /srv/tfm/app/server/admin.mjs
install -m 644 "$bundle_dir/app/server/leads.mjs" /srv/tfm/app/server/leads.mjs
install -d -m 755 /srv/tfm/app/node_modules/nodemailer
cp -a "$bundle_dir/app/node_modules/nodemailer/." /srv/tfm/app/node_modules/nodemailer/
chown -R root:root /srv/tfm/app/node_modules/nodemailer
find /srv/tfm/app/node_modules/nodemailer -type d -exec chmod 755 {} +
find /srv/tfm/app/node_modules/nodemailer -type f -exec chmod 644 {} +
install -m 600 -o root -g root "$bundle_dir/mail.env" /etc/tfm/mail.env
install -d -m 755 /etc/systemd/system/tfm-blog.service.d
install -m 644 "$bundle_dir/config/tfm-mail.conf" /etc/systemd/system/tfm-blog.service.d/mail.conf
install -m 644 "$bundle_dir/config/tfm-smtp.socket" /etc/systemd/system/tfm-smtp.socket
install -m 644 "$bundle_dir/config/tfm-smtp.service" /etc/systemd/system/tfm-smtp.service
install -m 644 "$bundle_dir/config/http.conf" /etc/nginx/conf.d/tfm-http.conf
install -m 644 "$bundle_dir/config/site.conf" /etc/nginx/sites-available/tyumen-factory.ru
# Only application assets and page shells: preserve live articles, uploaded images and admin password.
while IFS= read -r -d '' item; do
    relative=${item#"$bundle_dir/public/"}
    install -D -m 644 "$item" "/var/lib/tfm/public/$relative"
done < <(find "$bundle_dir/public" -type f -print0)
systemctl daemon-reload
systemd-analyze verify /etc/systemd/system/tfm-smtp.socket /etc/systemd/system/tfm-smtp.service
nginx -t
systemctl enable --now tfm-smtp.socket
systemctl start tfm-blog
for attempt in {1..20}; do
    if curl --fail --silent http://127.0.0.1:8484/blog/admin/api/session > /dev/null; then break; fi
    sleep 1
done
curl --fail --silent http://127.0.0.1:8484/blog/admin/api/session > /dev/null
systemctl reload nginx
# An end-to-end test uses the same protected local relay and service identity as the live API.
cat > /srv/tfm/app/server/mail-check.mjs <<'JS'
import { createLeadMailer } from './leads.mjs';
try {
  await createLeadMailer()({id:'TFM-VPS-TEST', kind:'lead', page:'Тест подключения на VPS',
    fields:{name:'Проверка VPS',contact:'Тест, отвечать не нужно',message:'Отправка заявок с сервера подключена.'}});
  console.log('VPS SMTP test accepted');
} catch (error) { console.error('VPS SMTP test failed:', error.code || 'unknown'); process.exitCode=1; }
JS
chmod 644 /srv/tfm/app/server/mail-check.mjs
systemd-run --quiet --wait --pipe --collect --unit=tfm-mail-check \
    --property=User=tfm-site --property=Group=www-data \
    --property=EnvironmentFile=/etc/tfm/mail.env \
    --property=IPAddressDeny=any --property=IPAddressAllow=localhost \
    /usr/local/bin/node /srv/tfm/app/server/mail-check.mjs
rm -f /srv/tfm/app/server/mail-check.mjs
trap - ERR
# No password remains in the user's uploaded update directory after a successful installation.
rm -f -- "$bundle_dir/mail.env"
echo "Mail forms installed. Previous version: $backup_dir"
echo 'Open https://tyumen-factory.ru/ and submit a test request.'
