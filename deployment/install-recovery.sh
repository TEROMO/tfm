#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
[[ $EUID -eq 0 ]] || { echo 'Run with sudo.'; exit 1; }
bundle_dir=$(cd -- "$(dirname -- "$0")" && pwd)
test -s /etc/tfm/mail.env
test -s /var/lib/tfm/private/admin.json
test -f /srv/tfm/app/node_modules/nodemailer/package.json
backup_dir="/root/tfm-before-recovery-$(date +%Y%m%d-%H%M%S)"
install -d -m 700 "$backup_dir"
tar -C / -czf "$backup_dir/runtime.tar.gz" srv/tfm/app/server etc/tfm/mail.env etc/nginx/sites-available/tyumen-factory.ru
find /var/lib/tfm/public -type f -name '*.html' -printf '%P\0' > "$backup_dir/html-files"
printf 'blog/admin/admin.css\0' >> "$backup_dir/html-files"
tar -C /var/lib/tfm/public --null -T "$backup_dir/html-files" -czf "$backup_dir/pages.tar.gz"
rollback() {
    trap - ERR
    systemctl stop tfm-blog || true
    tar -C / -xzf "$backup_dir/runtime.tar.gz"
    tar -C /var/lib/tfm/public -xzf "$backup_dir/pages.tar.gz"
    systemctl start tfm-blog
    nginx -t && systemctl reload nginx
    echo "Previous version restored. Backup: $backup_dir"
    exit 1
}
trap rollback ERR
systemctl stop tfm-blog
auth_before=$(sha256sum /var/lib/tfm/private/admin.json | cut -d ' ' -f 1)
for file in admin.mjs leads.mjs recovery.mjs; do install -m 644 -o root -g root "$bundle_dir/server/$file" "/srv/tfm/app/server/$file"; done
sed -i '/^ADMIN_RECOVERY_EMAIL=/d' /etc/tfm/mail.env
printf '\nADMIN_RECOVERY_EMAIL=catcodeomsu@mail.ru\n' >> /etc/tfm/mail.env
chmod 600 /etc/tfm/mail.env
install -m 644 -o root -g root "$bundle_dir/site.conf" /etc/nginx/sites-available/tyumen-factory.ru
find "$bundle_dir/assets" -maxdepth 1 -type f \( -name '*.js' -o -name '*.css' \) -exec install -m 644 -o root -g root -t /var/lib/tfm/public/assets {} +
install -m 644 -o root -g root "$bundle_dir/admin/index.html" /var/lib/tfm/public/blog/admin/index.html
install -m 644 -o root -g root "$bundle_dir/admin/admin.css" /var/lib/tfm/public/blog/admin/admin.css
/usr/local/bin/node "$bundle_dir/patch-pages.mjs" "$bundle_dir/assets.json"
[[ $(sha256sum /var/lib/tfm/private/admin.json | cut -d ' ' -f 1) == "$auth_before" ]]
nginx -t
systemctl start tfm-blog
for attempt in {1..20}; do
    if curl --fail --silent http://127.0.0.1:8484/blog/admin/api/session > /dev/null; then break; fi
    sleep 1
done
curl --fail --silent http://127.0.0.1:8484/blog/admin/api/session | /usr/local/bin/node --input-type=module -e 'import fs from "node:fs";const value=JSON.parse(fs.readFileSync(0,"utf8"));if(value.recoveryAvailable!==true)process.exit(1);'
systemctl reload nginx
cat > /srv/tfm/app/server/recovery-check.mjs <<'JS'
import {createSMTPTransport} from './leads.mjs';
try {await createSMTPTransport().verify();console.log('Recovery SMTP connection verified');}
catch(error){console.error('Recovery SMTP check failed:',error.code || 'unknown');process.exitCode=1;}
JS
chmod 644 /srv/tfm/app/server/recovery-check.mjs
systemd-run --quiet --wait --pipe --collect --unit=tfm-recovery-check \
    --property=User=tfm-site --property=Group=www-data \
    --property=EnvironmentFile=/etc/tfm/mail.env \
    --property=IPAddressDeny=any --property=IPAddressAllow=localhost \
    /usr/local/bin/node /srv/tfm/app/server/recovery-check.mjs
rm -f /srv/tfm/app/server/recovery-check.mjs
trap - ERR
echo 'Password recovery installed. Recovery email: catcodeomsu@mail.ru'
echo 'The current admin password is unchanged. Open /blog/admin/ and choose Forgot password.'
echo "Previous version: $backup_dir"
