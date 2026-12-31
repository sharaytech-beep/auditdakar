#!/usr/bin/env bash
# Crée le Secret « audit-secrets » de la DÉMONSTRATION. Une clé déjà enregistrée n'est jamais remplacée.
# Usage, sur le serveur : bash creer-secrets.sh   (demande seulement les accès SMTP ; rien n'est affiché)
set -euo pipefail
N=audit
kubectl get namespace "$N" >/dev/null 2>&1 || kubectl create namespace "$N"
if kubectl -n "$N" get secret audit-secrets >/dev/null 2>&1; then
  echo "Le Secret audit-secrets existe déjà : conservé. (Le remplacer rendrait la base et les pièces inaccessibles.)"
  exit 0
fi
read -r -p 'Serveur SMTP : ' SMTP_HOST
read -r -p 'Compte SMTP : ' SMTP_USER
read -r -s -p 'Mot de passe SMTP (masqué) : ' SMTP_PASSWORD; echo
[ -n "$SMTP_HOST" ] || { echo "Serveur SMTP obligatoire" >&2; exit 1; }
h() { openssl rand -hex 20; }
APP="$(h)"; MIGRATOR="$(h)"; REDIS="$(h)"
{
  echo "APP_ENCRYPTION_KEY=$(openssl rand -base64 32)"
  echo "MINIO_KMS_SECRET_KEY=audit:$(openssl rand -base64 32)"
  echo "DB_ADMIN_PASSWORD=$(h)"
  echo "DB_APP_PASSWORD=$APP"
  echo "DB_MIGRATOR_PASSWORD=$MIGRATOR"
  echo "DATABASE_URL=postgresql://app_user:$APP@audit-db:5432/audit"
  echo "DATABASE_MIGRATOR_URL=postgresql://app_migrator:$MIGRATOR@audit-db:5432/audit"
  echo "REDIS_PASSWORD=$REDIS"
  echo "REDIS_URL=redis://:$REDIS@audit-redis:6379"
  echo "MINIO_ROOT_PASSWORD=$(h)"
  echo "S3_SECRET_ACCESS_KEY=$(h)"
  echo "SMTP_HOST=$SMTP_HOST"
  echo "SMTP_USER=$SMTP_USER"
  echo "SMTP_PASSWORD=$SMTP_PASSWORD"
  echo "EMAIL_FROM=Plateforme Audit <$SMTP_USER>"
} | kubectl -n "$N" create secret generic audit-secrets --from-env-file=/dev/stdin >/dev/null
DOSSIER="$(cd "$(dirname "$0")" && pwd)"
kubectl -n "$N" create configmap audit-scripts --from-file=base.sh="$DOSSIER/../production/base.sh" \
  --from-file=minio.sh="$DOSSIER/../production/minio.sh" --dry-run=client -o yaml | kubectl apply -f - >/dev/null
echo "✔ Secret et scripts enregistrés. Ensuite : kubectl apply -f $DOSSIER/audit.yaml"
