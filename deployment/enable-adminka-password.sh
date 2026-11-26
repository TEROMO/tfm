#!/usr/bin/env bash
set -Eeuo pipefail
[[ $EUID -eq 0 ]] || { echo 'Run with sudo.'; exit 1; }
/usr/sbin/sshd -t
getent passwd adminka > /dev/null
config_file=/etc/ssh/sshd_config
backup_file="/etc/ssh/sshd_config.before-adminka-password-$(date +%Y%m%d-%H%M%S)"
cp -p -- "$config_file" "$backup_file"
chmod 600 "$backup_file"
restore() {
    trap - ERR
    cp -p -- "$backup_file" "$config_file"
    /usr/sbin/sshd -t && systemctl reload ssh
    echo 'Previous SSH configuration restored.'
    exit 1
}
trap restore ERR
temporary_file=$(mktemp)
trap 'rm -f -- "$temporary_file"' EXIT
sed '/^# BEGIN TFM ADMINKA PASSWORD$/,/^# END TFM ADMINKA PASSWORD$/d' "$config_file" > "$temporary_file"
cat >> "$temporary_file" <<'CONF'

# BEGIN TFM ADMINKA PASSWORD
Match User adminka
    PasswordAuthentication yes
    PubkeyAuthentication yes
    AuthenticationMethods publickey password
# END TFM ADMINKA PASSWORD
CONF
install -m 644 -o root -g root "$temporary_file" "$config_file"
/usr/sbin/sshd -t
adminka_config=$(/usr/sbin/sshd -T -C user=adminka,host=localhost,addr=127.0.0.1)
root_config=$(/usr/sbin/sshd -T -C user=root,host=localhost,addr=127.0.0.1)
other_config=$(/usr/sbin/sshd -T -C user=tfm-site,host=localhost,addr=127.0.0.1)
grep -qx 'passwordauthentication yes' <<< "$adminka_config"
grep -qx 'pubkeyauthentication yes' <<< "$adminka_config"
grep -qx 'authenticationmethods publickey password' <<< "$adminka_config"
grep -qx 'permitrootlogin no' <<< "$root_config"
grep -qx 'passwordauthentication no' <<< "$root_config"
grep -qx 'passwordauthentication no' <<< "$other_config"
systemctl reload ssh
trap - ERR
echo 'adminka: password and key login enabled. root: SSH login disabled.'
echo "Previous configuration: $backup_file"
echo 'Keep this session open and test ssh adminka@80.87.197.181 in a new window.'
