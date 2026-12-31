# Architecture

## Composants

```
Navigateur ──HTTPS──> Nginx (Dakar) ou Traefik (démonstration)
                        ├─ /                 → web   Next.js 15
                        ├─ /api              → api   NestJS (+ tâches BullMQ)
                        └─ /audit-documents  → MinIO (lien signé obligatoire)
api → PostgreSQL 16 (compte app_user, soumis à la RLS) · Redis · MinIO · ClamAV · SMTP · Chromium (PDF)
```

Un seul domaine : pas de CORS, cookie `SameSite=strict`. Seul Nginx est ouvert sur l'extérieur.

## Une requête, pas à pas

1. `RateLimitGuard` limite le débit, puis `AuthGuard` lit le cookie, vérifie la session (2FA comprise) et l'en-tête `x-requested-with` (CSRF).
2. Zod valide l'entrée (`@ZBody`, `@ZQuery`) ; le même schéma alimente Swagger.
3. Le service appelle `db.tenant(fn)` : une transaction, avec `app.cabinet_id`, `app.user_id`, adresse IP et navigateur posés par `set_config(…, true)`.
4. PostgreSQL applique la **RLS** : même une requête mal écrite ne voit que le cabinet courant.
5. `missionAccess` / `worksheetAccess` vérifient le rôle **dans la mission**. Hors équipe : 404, jamais 403 (on ne révèle pas l'existence).
6. Les triggers écrivent la **piste d'audit** dans la même transaction : pas de modification sans trace.

## Base de données

- `app_migrator` possède les tables et applique les migrations ; `app_user` sert à l'API, sans `BYPASSRLS` ni droit de créer des tables.
- Toute table métier : `cabinet_id`, `FORCE ROW LEVEL SECURITY`. Un test échoue si une table nouvelle n'est pas protégée.
- `audit_log` : écrite uniquement par des fonctions SQL, `UPDATE`/`DELETE` interdits par les droits **et** par trigger, empreintes chaînées par cabinet (`audit_verify()`).
- Feuille visée, mission clôturée : modifications refusées par trigger, quel que soit le chemin.
- Montants en `BIGINT` (FCFA), transmis en texte dans le JSON.

## Tâches longues

La table `jobs` fait foi (état, résultat) ; BullMQ ne transporte que l'identifiant. Imports, antivirus, export ZIP et report d'exercice passent par là. Une tâche commencée n'est jamais rejouée.

## Pièces

1. L'API crée la pièce « en attente » et donne un lien d'envoi signé (15 min au plus).
2. Le navigateur envoie le fichier directement à MinIO, qui le chiffre (SSE-S3).
3. Une tâche contrôle taille, signature du fichier et antivirus, puis calcule l'empreinte SHA-256. La pièce n'est disponible qu'ensuite.
4. Chaque lien de lecture est créé après contrôle des droits et journalisé.

## Code

| Dossier                                       | Rôle                                                                   |
| --------------------------------------------- | ---------------------------------------------------------------------- |
| `packages/shared`                             | Règles pures : montants, cycles, écarts, balances, droits, schémas Zod |
| `apps/api/src/core`                           | Configuration, base, contexte, HTTP, stockage, tâches, chiffrement     |
| `apps/api/src/<domaine>`                      | Un module par domaine                                                  |
| `apps/api/prisma`                             | Schéma et migrations (SQL brut pour RLS et triggers)                   |
| `apps/web/src`                                | Écrans ; `lib/api.ts` est le seul point d'appel de l'API               |
| `infra/production`, `docker-compose.prod.yml` | Dakar et installation sur site                                         |
| `infra/k8s`                                   | Démonstration en ligne                                                 |

## Poste sans Docker

`REDIS_URL`, `S3_ENDPOINT` et `CLAMAV_HOST` vides : tâches dans le processus, fichiers chiffrés sur disque, pas d'antivirus. **L'API refuse de démarrer ainsi en production.** La CI installe la vraie production et la contrôle.
