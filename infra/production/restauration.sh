#!/usr/bin/env bash
# REMPLACE la base et les pièces par celles d'une sauvegarde. L'état actuel est gardé à côté.
# Usage : restauration.sh <dossier-de-sauvegarde>
. "$(dirname "$0")/commun.sh"
S="${1:?Usage : restauration.sh <dossier-de-sauvegarde>}"
[ -f "$S/base.dump.gpg" ] || echec "$S ne contient pas de sauvegarde"
(cd "$S" && sha256sum --quiet -c SHA256SUMS) || echec "Sauvegarde abîmée"
echo "La base et les pièces actuelles de $DOMAIN seront remplacées par : $S"
[ "${CONFIRMER:-}" = RESTAURER ] || { read -r -p 'Taper RESTAURER pour continuer : ' r; [ "$r" = RESTAURER ] || echec "Abandon"; }
DEBUT=$SECONDS
MARQUE="$(date +%Y%m%d%H%M%S)"
# Vérifie la phrase secrète et l'archive avant de toucher aux données en place.
dechiffrer "$S/base.dump.gpg" > /dev/null || echec "SAUVEGARDE_PASSPHRASE ne correspond pas à cette sauvegarde"
dechiffrer "$S/pieces.tar.gpg" | tar -tf - > /dev/null || echec "Archive des pièces illisible"

dc up -d --wait db
dc stop nginx web api minio
sql() { dc exec -T db psql -q -U postgres -v ON_ERROR_STOP=1 -c "$1"; }
# Restaurée à côté puis échangée : la base actuelle reste intacte si la restauration échoue.
sql "CREATE DATABASE audit_$MARQUE OWNER app_migrator"
sql "REVOKE ALL ON DATABASE audit_$MARQUE FROM PUBLIC"
sql "GRANT CONNECT ON DATABASE audit_$MARQUE TO app_user"
dechiffrer "$S/base.dump.gpg" | dc exec -T db pg_restore -U postgres --exit-on-error -d "audit_$MARQUE"
sql "ALTER DATABASE audit RENAME TO audit_avant_$MARQUE"
sql "ALTER DATABASE audit_$MARQUE RENAME TO audit"

docker volume create "audit_minio_avant_$MARQUE" > /dev/null
docker run --rm -v audit_minio:/pieces -v "audit_minio_avant_$MARQUE:/avant" "$OUTILS" \
  sh -c 'cp -a /pieces/. /avant/ && find /pieces -mindepth 1 -delete'
dechiffrer "$S/pieces.tar.gpg" | docker run --rm -i -v audit_minio:/pieces "$OUTILS" tar -C /pieces -xf -
dc up -d --wait --wait-timeout 300 nginx
echo "✔ Restauré en $((SECONDS - DEBUT)) s."
echo "  État précédent gardé : base audit_avant_$MARQUE, volume audit_minio_avant_$MARQUE (à supprimer après vérification)."
