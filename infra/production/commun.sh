# shellcheck shell=bash disable=SC2034
# Fonctions communes, chargées par les scripts de ce dossier.
set -Eeuo pipefail
umask 077
RACINE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FICHIER="${ENV_FICHIER:-/etc/audit/audit.env}"
SAUVEGARDES="${SAUVEGARDES:-/var/backups/audit}"
OUTILS=nginx:1.28-alpine # image déjà présente, utilisée pour lire et écrire le volume des pièces
echec() { echo "✘ $*" >&2; exit 1; }
[ -r "$ENV_FICHIER" ] || echec "$ENV_FICHIER est absent ou illisible (lancer avec sudo)"
set -a; . "$ENV_FICHIER"; set +a
dc() { docker compose --env-file "$ENV_FICHIER" -f "$RACINE/docker-compose.prod.yml" "$@"; }
chiffrer() { gpg --batch --yes --quiet --symmetric --cipher-algo AES256 --pinentry-mode loopback --passphrase-file <(printf '%s' "${SAUVEGARDE_PASSPHRASE:?}") -o "$1"; }
dechiffrer() { gpg --batch --quiet --decrypt --pinentry-mode loopback --passphrase-file <(printf '%s' "${SAUVEGARDE_PASSPHRASE:?}") "$1"; }
alerte() { # alerte "Sujet" "Texte"
  echo "ALERTE : $1 — $2" >&2
  [ -n "${ALERTE_EMAIL:-}" ] || return 0
  local de; de="$(printf '%s' "$EMAIL_FROM" | sed -E 's/.*<([^>]+)>.*/\1/')"
  printf 'From: %s\nTo: %s\nSubject: [Audit] %s\nContent-Type: text/plain; charset=utf-8\n\n%s\n%s\n' \
    "$de" "$ALERTE_EMAIL" "$1" "$2" "$(hostname) - $(date '+%d/%m/%Y %H:%M')" |
    curl -sS --max-time 30 --ssl-reqd --url "smtp://$SMTP_HOST:${SMTP_PORT:-587}" \
      --config <([ -z "${SMTP_USER:-}" ] || printf 'user = "%s:%s"\n' "$SMTP_USER" "$SMTP_PASSWORD") \
      --mail-from "$de" --mail-rcpt "$ALERTE_EMAIL" --upload-file - || echo "Alerte e-mail non envoyée" >&2
}
