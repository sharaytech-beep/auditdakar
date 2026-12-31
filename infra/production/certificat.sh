#!/usr/bin/env bash
# Obtient ou renouvelle le certificat Let's Encrypt, puis recharge Nginx. À l'installation, puis chaque nuit.
. "$(dirname "$0")/commun.sh"
mkdir -p "$TLS_DIR"
if [ ! -f "$TLS_DIR/fullchain.pem" ]; then
  # Certificat provisoire : Nginx doit pouvoir démarrer pour répondre au contrôle de Let's Encrypt.
  openssl req -x509 -newkey rsa:2048 -nodes -days 3 -subj "/CN=$DOMAIN" -keyout "$TLS_DIR/privkey.pem" -out "$TLS_DIR/fullchain.pem" 2>/dev/null
  dc up -d --wait --wait-timeout 600 nginx
fi
ACME="$(docker volume inspect audit_acme -f '{{.Mountpoint}}')"
certbot certonly --webroot -w "$ACME" -d "$DOMAIN" --keep-until-expiring --non-interactive --agree-tos -m "$ALERTE_EMAIL"
cp -L "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" "/etc/letsencrypt/live/$DOMAIN/privkey.pem" "$TLS_DIR/"
dc exec -T nginx nginx -s reload
