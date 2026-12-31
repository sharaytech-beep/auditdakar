# Prompt 02 — Base multi-cabinets et isolation RLS

Fondation de sécurité. Ne pas passer au module suivant sans que les tests d'isolation passent.

1. Tables `cabinets`, `users`, `cabinet_members` (rôle global), `missions_members` viendra au module 06.
2. **Deux rôles PostgreSQL** : `app_migrator` (propriétaire, migrations) et `app_user` (utilisé par l'API, **sans BYPASSRLS**, sans droits DDL).
3. **RLS** : `ENABLE` + `FORCE ROW LEVEL SECURITY` sur toute table métier ; politiques `USING (cabinet_id = current_setting('app.cabinet_id')::uuid)` et `WITH CHECK` identique. Migration SQL brute versionnée.
4. **Contexte de requête** dans NestJS : intercepteur qui ouvre une transaction Prisma et exécute `SELECT set_config('app.cabinet_id', $1, true), set_config('app.user_id', $2, true)` avant toute requête (extension Prisma `$extends` ou service `TenantPrisma`). Interdiction d'utiliser le client Prisma brut dans les services métier (règle ESLint).
5. **Administrateur de la plateforme** : accès technique sans lecture des données des dossiers (politiques dédiées).
6. **Générateur de tests d'isolation** : pour chaque table métier, test automatique qui crée des données dans le cabinet A et vérifie qu'avec le contexte B : `SELECT` vide, `UPDATE`/`DELETE` sans effet, `INSERT` avec `cabinet_id` de A refusé. Test qui échoue si une table métier n'a pas de politique (requête sur `pg_policies`).

Terminé quand : les tests d'isolation passent et la CI échoue si une nouvelle table n'est pas protégée.
