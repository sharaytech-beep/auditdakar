#!/usr/bin/env bash
# Crée /etc/audit/audit.env avec des secrets aléatoires. Une valeur déjà présente n'est JAMAIS remplacée.
set -euo pipefail
umask 077
F="${ENV_FICHIER:-/etc/audit/audit.env}"
mkdir -p "$(dirname "$F")"
[ -f "$F" ] || cp "$(dirname "$0")/audit.env.example" "$F"
chmod 600 "$F"
for cle in APP_ENCRYPTION_KEY MINIO_KMS_KEY DB_ADMIN_PASSWORD DB_MIGRATOR_PASSWORD DB_APP_PASSWORD \
  REDIS_PASSWORD MINIO_ROOT_PASSWORD S3_SECRET_ACCESS_KEY SAUVEGARDE_PASSPHRASE; do
  grep -q "^$cle=$" "$F" || continue
  case "$cle" in
    APP_ENCRYPTION_KEY | MINIO_KMS_KEY) v="$(openssl rand -base64 32)" ;;
    *) v="$(openssl rand -hex 20)" ;;
  esac
  sed -i "s|^$cle=$|$cle=$v|" "$F"
  echo "Créé : $cle"
done
echo "Compléter DOMAIN, VERSION, SMTP_*, ALERTE_EMAIL et SAUVEGARDE_DISTANTE dans $F."
echo "Recopier APP_ENCRYPTION_KEY, MINIO_KMS_KEY et SAUVEGARDE_PASSPHRASE dans un coffre HORS du serveur."
