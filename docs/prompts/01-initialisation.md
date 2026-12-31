# Prompt 01 — Initialisation du monorepo

1. Monorepo **pnpm + Turborepo** : `apps/web` (Next.js 15, TS strict, Tailwind v4, shadcn/ui), `apps/api` (NestJS, Swagger sur `/api/docs`), `packages/shared` (Zod, types, constantes), `packages/config` (ESLint, TS, Prettier).
2. `docker-compose.yml` (fourni) : PostgreSQL 16, Redis, MinIO (SSE activé), Mailpit. `.env.example` complet.
3. **Prisma** dans `apps/api` (schéma vide + première migration), script `db:migrate`, `db:seed`.
4. **BullMQ** branché (file `default`, tableau de bord Bull Board protégé en dev).
5. Communication web ↔ API : client typé généré depuis OpenAPI (ex. `openapi-typescript`), gestion des erreurs uniforme (format Problem Details).
6. Qualité : ESLint, Prettier, typecheck, Vitest (shared, web), Jest + Supertest (api), Playwright ; Husky + lint-staged ; **CI GitHub Actions** (lint, typecheck, tests avec services PostgreSQL et Redis, build).
   Reprendre les réglages d'EDUCORE (D12) et ses Dockerfiles `apps/api` et `apps/web`. Le workflow contient aussi les étapes images et déploiement de la **démonstration en ligne** (D14), inactives tant que la variable de dépôt `DEPLOY_ENABLED` n'est pas `true`.
7. Rédiger `docs/architecture/ARCHITECTURE.md` (schéma des composants, flux d'une requête, transactions et RLS, tâches) et compléter `DECISIONS.md`.

Terminé quand : `pnpm dev` lance le web et l'API, `/api/docs` répond, la CI passe.
