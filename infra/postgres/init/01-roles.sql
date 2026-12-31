-- Rôles de développement (le module 02 les complète). Ne jamais utiliser ces mots de passe en production.
CREATE ROLE app_migrator LOGIN PASSWORD 'app_migrator';
CREATE ROLE app_user LOGIN PASSWORD 'app_user' NOBYPASSRLS;
GRANT ALL PRIVILEGES ON DATABASE audit TO app_migrator;
GRANT CONNECT ON DATABASE audit TO app_user;
