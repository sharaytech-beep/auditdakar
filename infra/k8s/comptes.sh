#!/usr/bin/env bash
# DÉMONSTRATION : active les e-mails, remplace les adresses fictives par de vraies, crée le super admin.
# Usage, sur le serveur : bash /opt/audit/infra/k8s/comptes.sh      Entrée à une question = ne rien changer.
set -euo pipefail
k() { kubectl -n audit "$@"; }
cli() { k exec deployment/audit-api -c api -- node dist/cli/main.js "$@" </dev/null; }
b64() { printf '%s' "$1" | base64 | tr -d '\n'; }

echo '1/3 Envoi des e-mails'
read -r -p "Serveur d'e-mail, par exemple smtp.gmail.com : " HOTE
if [ -n "$HOTE" ]; then
  read -r -p "Compte d'envoi (adresse e-mail) : " COMPTE
  read -r -s -p "Mot de passe d'application (masqué) : " PASSE; echo
  [ -n "$COMPTE" ] && [ -n "$PASSE" ] || { echo 'Compte et mot de passe obligatoires.' >&2; exit 1; }
  # Gmail affiche ce mot de passe avec des espaces : ils n'en font pas partie.
  case "$HOTE" in *gmail*) PASSE="${PASSE// /}" ;; esac
  k patch secret audit-secrets --patch-file /dev/stdin >/dev/null <<J
{"data":{"SMTP_HOST":"$(b64 "$HOTE")","SMTP_USER":"$(b64 "$COMPTE")","SMTP_PASSWORD":"$(b64 "$PASSE")","EMAIL_FROM":"$(b64 "Plateforme Audit <$COMPTE>")"}}
J
  echo "  Redémarrage de l'application (une à deux minutes)…"
  k rollout restart deployment/audit-api >/dev/null
  k rollout status deployment/audit-api --timeout=300s >/dev/null
  cli tester-email "$COMPTE" || { echo "L'envoi a échoué : vérifiez le compte et le mot de passe, puis relancez ce script. Aucun compte n'a été modifié." >&2; exit 1; }
fi

echo '2/3 Adresses des comptes de démonstration'
for r in associe chef auditeur eqcr admin; do
  read -r -p "  Vraie adresse pour « $r » : " ADRESSE
  [ -z "$ADRESSE" ] || cli changer-email "$r@demo.test" "$ADRESSE" || echo '  Non changée, on continue.' >&2
done

echo '3/3 Super administrateur (application Authenticator uniquement)'
read -r -p '  Son adresse e-mail : ' ADRESSE
[ -z "$ADRESSE" ] || cli super-admin "$ADRESSE" || echo '  Non créé.' >&2
echo '✔ Terminé : https://audit.sharay.tech'
