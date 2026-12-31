#!/usr/bin/env bash
# Toutes les 5 minutes (cron). Une alerte au début de chaque incident, une à la fin.
. "$(dirname "$0")/commun.sh"
ETAT="${SAUVEGARDES:?}/etat"
mkdir -p "$ETAT"
verifier() { # verifier nom "message" commande…
  local nom="${1:?}" message="$2"
  shift 2
  if "$@" >/dev/null 2>&1; then
    if [ -f "$ETAT/$nom" ]; then
      rm "${ETAT:?}/${nom:?}"
      alerte "Résolu : $nom" "Le contrôle « $nom » est de nouveau bon."
    fi
  elif [ ! -f "$ETAT/$nom" ]; then
    touch "$ETAT/$nom"
    alerte "$nom" "$message"
  fi
}
disque() { [ "$(df --output=pcent "$SAUVEGARDES" / | tail -n +2 | tr -dc '0-9\n' | sort -n | tail -1)" -lt 85 ]; }
recente() { [ $(($(date +%s) - $(cat "$SAUVEGARDES/.derniere"))) -lt 97200 ]; }
conteneurs() { [ -z "$(docker ps -aq --filter label=com.docker.compose.project=audit --filter health=unhealthy)" ]; }
verifier application "L'application ne répond pas." curl -fsSk --max-time 15 --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/api/v1/health"
verifier conteneurs "Un service est en mauvaise santé (docker ps)." conteneurs
verifier disque "Un disque est rempli à plus de 85 %." disque
verifier certificat "Le certificat HTTPS expire dans moins de 15 jours." openssl x509 -checkend 1296000 -noout -in "$TLS_DIR/fullchain.pem"
verifier sauvegarde "Aucune sauvegarde réussie depuis plus de 27 heures." recente
