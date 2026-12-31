# Plateforme d'audit et de commissariat aux comptes (SYSCOHADA révisé)

Application multi-cabinets : missions, feuilles de travail par cycle, balances et feuilles maîtresses, pièces chiffrées, revue et visas, piste d'audit inaltérable. Production hébergée à Dakar.

## Démarrer

```bash
pnpm install
cp .env.example .env          # renseigner APP_ENCRYPTION_KEY (commande dans le fichier)
docker compose up -d          # sans Docker : pnpm db:local (PostgreSQL 16+ installé)
pnpm build && pnpm db:migrate && pnpm db:seed
cd apps/api && node dist/cli/main.js demo && cd ../..   # cabinet fictif, mot de passe affiché une fois
pnpm dev                      # site http://localhost:3000 · API http://localhost:4000 · Swagger /api/docs
```

Avec Docker, mettre le port 5432 dans `.env` au lieu de 5433.

## Tester

| Commande                                                 | Contenu                                         |
| -------------------------------------------------------- | ----------------------------------------------- |
| `pnpm lint` · `pnpm typecheck` · `pnpm test`             | Qualité, règles métier, API (base `audit_test`) |
| `pnpm build && pnpm test:e2e`                            | Parcours navigateur (base `audit_e2e_test`)     |
| `node tests/fumee/parcours.mjs <adresse> <mot de passe>` | Contrôle d'une installation de démonstration    |

## Documentation

- État : `PROJECT_STATUS.md` · Décisions : `docs/architecture/DECISIONS.md` · Architecture : `docs/architecture/ARCHITECTURE.md`
- Sécurité : `docs/securite/ASVS.md` · Écarts avec le prototype : `docs/prototype/ECARTS.md`
- Livrables : `docs/livrables/` (administration, utilisateurs, CDP, transfert, licences, démonstration)
