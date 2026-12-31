#!/bin/sh
# Premier démarrage de PostgreSQL : app_migrator possède les tables, app_user (l'API) reste soumis à la RLS.
set -eu
psql -v ON_ERROR_STOP=1 -U postgres -v m="$DB_MIGRATOR_PASSWORD" -v a="$DB_APP_PASSWORD" <<'SQL'
CREATE ROLE app_migrator LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD :'m';
CREATE ROLE app_user LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD :'a';
CREATE DATABASE audit OWNER app_migrator;
REVOKE ALL ON DATABASE audit FROM PUBLIC;
GRANT CONNECT ON DATABASE audit TO app_user;
\connect audit
ALTER SCHEMA public OWNER TO app_migrator;
SQL
