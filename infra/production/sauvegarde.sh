#!/usr/bin/env bash
# Sauvegarde : base + pièces, chiffrées GPG (AES-256), envoyées à distance. 30 quotidiennes et 12 mensuelles gardées.
. "$(dirname "$0")/commun.sh"
trap 'alerte "Échec de la sauvegarde" "Ligne $LINENO de sauvegarde.sh"' ERR
JOUR="$(date +%Y-%m-%d_%H%M%S)"
QUOTIDIENNES="${SAUVEGARDES:?}/quotidiennes"
MENSUELLES="${SAUVEGARDES:?}/mensuelles"
mkdir -p "$QUOTIDIENNES" "$MENSUELLES"
exec 9> "$SAUVEGARDES/.verrou"
flock -n 9 || echec "Une sauvegarde est déjà en cours"
T="$SAUVEGARDES/encours-$JOUR"
D="$QUOTIDIENNES/$JOUR"
mkdir "$T"

# Superutilisateur : la RLS forcée empêche même le propriétaire des tables de tout lire.
dc exec -T db pg_dump -U postgres --format=custom audit | chiffrer "$T/base.dump.gpg"
# Après la base : toute pièce connue de la base est donc dans l'archive. Déjà chiffrées par MinIO, elles le sont une
# seconde fois ici, et passent en flux (rien n'est écrit en clair).
docker run --rm -v audit_minio:/pieces:ro "$OUTILS" tar -C /pieces -cf - . | chiffrer "$T/pieces.tar.gpg"

# Contrôle : tout se déchiffre et se relit.
dechiffrer "$T/base.dump.gpg" | dc exec -T db pg_restore --list | grep 'TABLE DATA public audit_log' > /dev/null
dechiffrer "$T/pieces.tar.gpg" | tar -tf - > /dev/null
printf 'VERSION=%s\n' "$VERSION" > "$T/version"
(cd "$T" && sha256sum base.dump.gpg pieces.tar.gpg version > SHA256SUMS)
mv "$T" "$D"

M="$MENSUELLES/$(date +%Y-%m)"
[ -d "$M" ] || cp -al "$D" "$M"
# Ne garde que les plus récentes ; seuls des dossiers datés sont visés.
garder() { # garder <dossier> <nombre>
  find "${1:?}" -mindepth 1 -maxdepth 1 -type d -name '20??-*' | sort | head -n "-${2:?}" | xargs -r rm -r --
}
garder "$QUOTIDIENNES" 30
garder "$MENSUELLES" 12

if [ -n "${SAUVEGARDE_DISTANTE:-}" ]; then
  rclone copy "$D" "$SAUVEGARDE_DISTANTE/quotidiennes/$JOUR" --retries 5
  rclone copy "$M" "$SAUVEGARDE_DISTANTE/mensuelles/$(date +%Y-%m)" --retries 5
  rclone check "$D" "$SAUVEGARDE_DISTANTE/quotidiennes/$JOUR" --one-way
  rclone delete "$SAUVEGARDE_DISTANTE/quotidiennes" --min-age 31d --rmdirs
  rclone delete "$SAUVEGARDE_DISTANTE/mensuelles" --min-age 370d --rmdirs
else
  alerte "Sauvegarde sans copie distante" "SAUVEGARDE_DISTANTE est vide : un incident du serveur emporterait aussi les sauvegardes."
fi
date +%s > "$SAUVEGARDES/.derniere"
echo "✔ Sauvegarde $D ($(du -sh "$D" | cut -f1))"
