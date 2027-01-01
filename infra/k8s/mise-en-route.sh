#!/usr/bin/env bash
# Sépare la vraie application (audit.sharay.tech) de la démonstration (audit-demo.sharay.tech).
# Usage, sur le serveur : bash /opt/audit/infra/k8s/mise-en-route.sh      Peut être relancé sans danger.
# Une seule question : l'adresse du super administrateur (Entrée = déjà créé). Aucun secret n'est affiché.
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
k() { kubectl -n audit "$@"; }
cli() { k exec deployment/audit-api -c api -- node dist/cli/main.js "$@" </dev/null; }
b64() { base64 | tr -d '\n'; }
stop() { echo "$1" >&2; exit 1; }

IMAGE="$(k get deployment audit-api -o jsonpath='{.spec.template.spec.containers[0].image}')"
k exec deployment/audit-api -c api -- test -f dist/cli/demo-content.js ||
  stop "La nouvelle version n'est pas encore installée : attendez que « deploiement » soit vert sur GitHub, puis relancez."

echo '1/4 Démonstration'
if ! k get deployment audit-demo >/dev/null 2>&1; then
  LIBRE="$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)"
  [ "$LIBRE" -ge 900 ] || stop "Mémoire disponible insuffisante : $LIBRE Mo (900 attendus). Rien n'a été changé."
fi
if ! k get secret audit-demo-secrets >/dev/null 2>&1; then
  APP="$(openssl rand -hex 20)"; MIGRATOR="$(openssl rand -hex 20)"
  {
    echo "APP_ENCRYPTION_KEY=$(openssl rand -base64 32)"
    echo "DB_ADMIN_PASSWORD=$(openssl rand -hex 20)"
    echo "DB_APP_PASSWORD=$APP"
    echo "DB_MIGRATOR_PASSWORD=$MIGRATOR"
    echo "DATABASE_URL=postgresql://app_user:$APP@127.0.0.1:5432/audit"
    echo "DATABASE_MIGRATOR_URL=postgresql://app_migrator:$MIGRATOR@127.0.0.1:5432/audit"
  } | k create secret generic audit-demo-secrets --from-env-file=/dev/stdin >/dev/null
fi
sed "s#sharaytech/audit-api:latest#$IMAGE#" "$D/demo.yaml" | kubectl apply -f - >/dev/null
if ! k rollout status deployment/audit-demo --timeout=420s >/dev/null; then
  k get pods -l app=audit-demo >&2
  k logs deployment/audit-demo --all-containers --tail=30 >&2 || true
  stop "La démonstration ne démarre pas (à transmettre). La vraie application n'a pas été touchée."
fi
echo '  ✔ https://audit-demo.sharay.tech'

echo "2/4 E-mails, avec la boîte d'EDUCORE (immo@sharay.tech)"
PASSE="$(kubectl -n educore get secret educore-secrets -o jsonpath='{.data.SMTP_PASSWORD}')"
[ -n "$PASSE" ] || stop "Le mot de passe d'envoi est absent du secret d'EDUCORE."
k patch secret audit-secrets --patch-file /dev/stdin >/dev/null <<J
{"data":{"SMTP_HOST":"$(printf %s srv200.arobase360.com | b64)","SMTP_USER":"$(printf %s immo@sharay.tech | b64)","SMTP_PASSWORD":"$PASSE","EMAIL_FROM":"$(printf %s 'Plateforme Audit <immo@sharay.tech>' | b64)"}}
J
k set env deployment/audit-api -c api SMTP_PORT=587 SIGNUP_ENABLED=true SIGNUP_NOTICE="Site d'essai : n'y mettez pas encore de vrais dossiers clients. La version définitive sera hébergée à Dakar." TOTP_ISSUER='Plateforme Audit' DEMO_URL=https://audit-demo.sharay.tech >/dev/null
k rollout restart deployment/audit-api >/dev/null
k rollout status deployment/audit-api --timeout=300s >/dev/null
cli tester-email immo@sharay.tech || stop "L'envoi d'e-mails a échoué (message à transmettre). Relancez ensuite ce script."

echo '3/4 Super administrateur (application Authenticator)'
read -r -p '  Son adresse e-mail (Entrée = déjà créé) : ' ADRESSE
[ -z "$ADRESSE" ] || cli super-admin "$ADRESSE" || echo '  Non créé, voir le message ci-dessus.' >&2

echo '4/4 Retrait des comptes fictifs de la vraie application'
cli retirer-demo
echo '✔ Vraie application : https://audit.sharay.tech      Démonstration : https://audit-demo.sharay.tech'
