#!/usr/bin/env bash
# Installe la DÉMONSTRATION dans le namespace « audit ». Ne touche à aucun autre site. Peut être relancé sans danger.
# Usage, sur le serveur : bash /opt/audit/infra/k8s/installer.sh
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
k() { kubectl -n audit "$@"; }

# Contrôle de la place seulement avant la première installation.
if ! k get deployment audit-db >/dev/null 2>&1; then
  LIBRE="$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)"
  [ "$LIBRE" -ge 2500 ] || { echo "Mémoire disponible insuffisante : $LIBRE Mo (2500 attendus). Rien n'a été installé." >&2; exit 1; }
  DISQUE="$(df --output=pcent / | tail -1 | tr -dc 0-9)"
  [ "$DISQUE" -lt 82 ] || { echo "Disque trop rempli : $DISQUE %. Rien n'a été installé." >&2; exit 1; }
fi

echo '1/4 Secrets'
bash "$D/creer-secrets.sh"
echo '2/4 Installation'
kubectl apply -f "$D/audit.yaml" >/dev/null
echo '3/4 Démarrage (5 à 10 minutes la première fois)'
for s in db redis minio api web clamav; do
  if k rollout status "deployment/audit-$s" --timeout=900s >/dev/null; then
    echo "  ✔ $s"
  else
    echo "  ✗ $s ne démarre pas. À transmettre :" >&2
    k get pods -o wide >&2
    k logs "deployment/audit-$s" --all-containers --tail=30 >&2 || true
    exit 1
  fi
done
echo '4/4 Comptes de démonstration'
k exec deployment/audit-api -c api -- node dist/cli/main.js demo ||
  echo '(Si la démonstration existe déjà, le mot de passe affiché la première fois reste valable.)'
echo 'Adresse : https://audit.sharay.tech'
