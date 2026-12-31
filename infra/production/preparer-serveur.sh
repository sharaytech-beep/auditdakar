#!/usr/bin/env bash
# Durcit un serveur Ubuntu/Debian NEUF et dédié : compte, SSH par clé sur port choisi, UFW, Fail2ban, mises à jour, heure.
# Usage (root) : PORT_SSH=2222 COMPTE=exploitant bash preparer-serveur.sh
# Garder la session SSH ouverte et tester une NOUVELLE connexion avant de la fermer.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "À lancer en root" >&2; exit 1; }
PORT_SSH="${PORT_SSH:?PORT_SSH manquant}"; COMPTE="${COMPTE:?COMPTE manquant}"
[[ "$PORT_SSH" =~ ^[0-9]{4,5}$ && "$COMPTE" =~ ^[a-z][a-z0-9-]+$ ]] || { echo "PORT_SSH ou COMPTE invalide" >&2; exit 1; }

apt-get update
apt-get install -y ufw fail2ban unattended-upgrades chrony curl gnupg rclone openssl certbot docker.io docker-compose-v2
id "$COMPTE" >/dev/null 2>&1 || adduser --disabled-password --gecos '' "$COMPTE"
usermod -aG sudo "$COMPTE"
CLES="/home/$COMPTE/.ssh/authorized_keys"
if [ ! -s "$CLES" ]; then
  # Sans clé installée, désactiver les mots de passe enfermerait tout le monde dehors.
  [ -s /root/.ssh/authorized_keys ] || { echo "Aucune clé SSH installée : ajoutez-en une dans $CLES puis relancez." >&2; exit 1; }
  install -d -m 700 -o "$COMPTE" -g "$COMPTE" "/home/$COMPTE/.ssh"
  install -m 600 -o "$COMPTE" -g "$COMPTE" /root/.ssh/authorized_keys "$CLES"
fi
[ "$(passwd -S "$COMPTE" | cut -d' ' -f2)" = P ] || { echo "Mot de passe de $COMPTE (il sert à sudo, jamais à SSH) :"; passwd "$COMPTE"; }

cat > /etc/ssh/sshd_config.d/10-audit.conf <<CONF
Port $PORT_SSH
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
AllowUsers $COMPTE
MaxAuthTries 3
X11Forwarding no
CONF
sshd -t

ufw default deny incoming
ufw default allow outgoing
ufw allow "$PORT_SSH/tcp"
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

mkdir -p /var/log/audit
touch /var/log/audit/acces.log
cat > /etc/fail2ban/filter.d/audit-connexion.conf <<'CONF'
[Definition]
failregex = ^<HOST> - \[.*\] "POST /api/v1/auth/(?:login|2fa/verify)" (?:401|403|429)\s
CONF
cat > /etc/fail2ban/jail.d/audit.conf <<CONF
[sshd]
enabled = true
port = $PORT_SSH
maxretry = 4
bantime = 1h
[audit-connexion]
enabled = true
port = http,https
logpath = /var/log/audit/acces.log
maxretry = 20
findtime = 10m
bantime = 30m
# Les ports publiés par Docker ne passent pas par la chaîne INPUT
chain = DOCKER-USER
CONF
cat > /etc/logrotate.d/audit <<'CONF'
/var/log/audit/*.log {
  weekly
  rotate 26
  compress
  missingok
  copytruncate
}
CONF
echo 'APT::Periodic::Update-Package-Lists "1"; APT::Periodic::Unattended-Upgrade "1";' > /etc/apt/apt.conf.d/20auto-upgrades
timedatectl set-timezone Africa/Dakar
systemctl enable --now docker chrony fail2ban unattended-upgrades
systemctl restart fail2ban
systemctl disable --now ssh.socket 2>/dev/null || true
systemctl enable ssh
systemctl restart ssh
echo "✔ Serveur prêt. Testez MAINTENANT dans une autre fenêtre : ssh -p $PORT_SSH $COMPTE@serveur"
