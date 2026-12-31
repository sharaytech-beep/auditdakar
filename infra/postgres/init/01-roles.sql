-- Rôles et bases de DÉVELOPPEMENT. Ne jamais utiliser ces mots de passe en production.
--   app_migrator : propriétaire des tables, exécute les migrations ;
--   app_user     : utilisé par l'API, ni propriétaire ni BYPASSRLS : la RLS s'applique toujours à lui.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_migrator') THEN
    CREATE ROLE app_migrator LOGIN NOSUPERUSER NOBYPASSRLS CREATEDB PASSWORD 'app_migrator';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD 'app_user';
  END IF;
END
$$;
SELECT 'CREATE DATABASE audit' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'audit')\gexec
SELECT 'CREATE DATABASE audit_test' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'audit_test')\gexec
ALTER DATABASE audit OWNER TO app_migrator;
ALTER DATABASE audit_test OWNER TO app_migrator;
REVOKE ALL ON DATABASE audit, audit_test FROM PUBLIC;
GRANT CONNECT ON DATABASE audit, audit_test TO app_user;
\connect audit
ALTER SCHEMA public OWNER TO app_migrator;
GRANT USAGE ON SCHEMA public TO app_user;
\connect audit_test
ALTER SCHEMA public OWNER TO app_migrator;
GRANT USAGE ON SCHEMA public TO app_user;
