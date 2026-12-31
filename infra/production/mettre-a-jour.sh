#!/usr/bin/env bash
# Met à jour : sauvegarde, téléchargement, migrations, redémarrage. Usage : mettre-a-jour.sh <version>
. "$(dirname "$0")/commun.sh"
NOUVELLE="${1:?Usage : mettre-a-jour.sh <version>}"
ANCIENNE="$VERSION"
[[ "$NOUVELLE" =~ ^[A-Za-z0-9._-]+$ ]] || echec "Version invalide"
bash "$RACINE/infra/production/sauvegarde.sh"
export VERSION="$NOUVELLE"
dc pull api web
sed -i "s|^VERSION=.*|VERSION=$NOUVELLE|" "$ENV_FICHIER"
if dc up -d --wait --wait-timeout 300 nginx; then
  echo "✔ Version $NOUVELLE en service"
else
  dc logs --tail 60 migrate api
  sed -i "s|^VERSION=.*|VERSION=$ANCIENNE|" "$ENV_FICHIER"
  alerte "Mise à jour échouée" "Version $NOUVELLE. La configuration est revenue à $ANCIENNE : voir le guide d'administration."
  exit 1
fi
