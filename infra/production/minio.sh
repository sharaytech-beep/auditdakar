#!/bin/sh
# Bucket privé et chiffré ; l'API reçoit un compte limité à ce bucket, jamais le compte administrateur.
set -eu
# Selon l'image, le client s'appelle mc ou mcli.
command -v mc >/dev/null 2>&1 || mc() { mcli "$@"; }
i=0
until mc alias set local http://minio:9000 administrateur "$MINIO_ROOT_PASSWORD" >/dev/null 2>&1; do
  i=$((i + 1)); [ "$i" -lt 60 ] || { echo 'MinIO ne répond pas' >&2; exit 1; }; sleep 1
done
mc mb --ignore-existing local/audit-documents
mc anonymous set none local/audit-documents
mc encrypt set sse-s3 local/audit-documents
cat > /tmp/droits.json <<'J'
{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["s3:GetObject","s3:PutObject","s3:DeleteObject"],"Resource":["arn:aws:s3:::audit-documents/*"]},
 {"Effect":"Allow","Action":["s3:ListBucket","s3:GetBucketLocation"],"Resource":["arn:aws:s3:::audit-documents"]}]}
J
mc admin policy create local audit-api /tmp/droits.json
mc admin user add local audit-api "$S3_SECRET_ACCESS_KEY"
# Refusé si le droit est déjà attaché : le contrôle qui suit fait foi.
mc admin policy attach local audit-api --user audit-api 2>/dev/null || true
# Sans grep : l'image du stockage ne le contient pas.
compte=$(mc admin user info local audit-api)
case "$compte" in
  *'PolicyName: audit-api'*) echo 'Stockage prêt' ;;
  *) echo "Droit audit-api absent : $compte" >&2; exit 1 ;;
esac
