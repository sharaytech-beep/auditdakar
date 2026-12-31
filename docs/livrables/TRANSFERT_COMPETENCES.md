# Transfert de compétences (4 heures)

| Durée  | Sujet                                                                           | Exercice                                                       |
| ------ | ------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 0 h 45 | Architecture : composants, trajet d'une requête, tâches (`ARCHITECTURE.md`)     | Suivre l'enregistrement d'une feuille, de l'écran à la base    |
| 0 h 45 | Isolation et piste d'audit : RLS, triggers, verrous (migration de sécurité)     | Lire les données d'un autre cabinet en SQL : constater l'échec |
| 0 h 45 | Code : organisation, schémas Zod, droits, tests                                 | Ajouter un champ à un client, migration et test compris        |
| 0 h 15 | Pause                                                                           |                                                                |
| 0 h 45 | Exploitation : installation, mise à jour, surveillance (guide d'administration) | Mettre à jour la préproduction                                 |
| 0 h 30 | Sauvegarde et restauration                                                      | Restaurer la préproduction et chronométrer                     |
| 0 h 15 | Questions, remise des accès                                                     | Signer le procès-verbal                                        |

## Démarrer sur un poste

```bash
pnpm install
cp .env.example .env            # puis renseigner APP_ENCRYPTION_KEY
docker compose up -d            # ou, sans Docker : pnpm db:local
pnpm build && pnpm db:migrate && pnpm db:seed
cd apps/api && node dist/cli/main.js demo && cd ../..
pnpm dev                        # site : 3000 · API : 4000 · Swagger : /api/docs
```

Avec Docker, remplacer le port 5433 par 5432 dans `.env`.

## Ajouter une table

1. Modèle Prisma avec `cabinet_id`, puis migration SQL : RLS forcée, politique et, si la table est sensible, trigger d'audit.
2. `pnpm test` : `isolation.spec.ts` échoue tant que la table n'est pas protégée.

## Procès-verbal de livraison (modèle)

Entre **[prestataire]** et **[client]**, le **[date]** : remise du dépôt Git complet avec son historique, de la documentation, des accès au serveur et des secrets ; session de transfert effectuée ; propriété intégrale du code cédée au client, hors composants libres (`LICENCES.md`). Réserves : **[…]**. Signatures.
