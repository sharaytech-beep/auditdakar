# CLAUDE.md — Plateforme SaaS d'Audit & Commissariat aux Comptes (SYSCOHADA révisé)

Application **multi-cabinets** pour les cabinets d'expertise comptable et de commissariat aux comptes de l'espace OHADA, développée **sur mesure** à partir du prototype du client, et hébergée **sur un serveur à Dakar** (loi sénégalaise 2008-12, secret professionnel ONECCA). Le client devient **propriétaire de tout le code** (cession intégrale).

Lis ce fichier en entier au début de chaque session, puis `PROJECT_STATUS.md`.

## 1. Documents de référence
- `docs/APPEL_OFFRES_ORIGINAL.md` : appel d'offres et CCTP du client (**fait foi** avec le prototype).
- `docs/PRD.md` : cahier des charges structuré par module.
- `docs/prototype/` : relevé du prototype du client (écrans, cycles A1–A13, rôles, états). **Le prototype fait foi** pour l'ergonomie et les règles métier.
- `docs/architecture/DECISIONS.md`, `docs/architecture/ARCHITECTURE.md` (créé au module 01).
- `docs/QUESTIONS_CLIENT.md`, `docs/PLANNING.md`.

## 2. Méthode
- Module par module, dans l'ordre : `docs/prompts/00` → `19`. Commande `/module NN`.
- Avant de coder : relis le prompt, le PRD et le relevé du prototype pour ce module ; annonce ton plan en 5 lignes maximum.
- Après chaque module : Définition de terminé (§7), `PROJECT_STATUS.md`, `CHANGELOG.md`, `docs/modules/NN-nom.md`, commit.
- **On reprend le comportement du prototype, jamais son code.**

## 3. Stack imposée (cf. CCTP §2) — toute modification → `DECISIONS.md`
- Monorepo **pnpm + Turborepo** : `apps/web` (Next.js 15, App Router, TypeScript strict, Tailwind v4, shadcn/ui), `apps/api` (**NestJS**, API REST documentée **OpenAPI/Swagger**), `packages/shared` (schémas Zod, types, règles SYSCOHADA).
- **PostgreSQL 16** + **Prisma** (migrations versionnées ; SQL brut pour les politiques **RLS** et les **triggers** d'audit).
- **MinIO** (S3 auto-hébergé) avec **chiffrement côté serveur (SSE)**, accès uniquement par **URLs signées ≤ 15 min**.
- **BullMQ + Redis** pour les traitements longs (imports, exports ZIP, PDF, e-mails).
- Authentification : sessions sécurisées (cookies httpOnly, SameSite=strict), **argon2id**, **2FA obligatoire** (TOTP + code par e-mail). **Super admin de la plateforme : application Authenticator (TOTP) uniquement**, jamais de code par e-mail (D13).
- PDF : **Playwright** (HTML → PDF) ; Excel : **exceljs** ; import : **SheetJS** ; ZIP : **archiver**.
- Tests : **Vitest** (unitaires), **Jest/Supertest** (API NestJS), **Playwright** (bout en bout).
- Déploiement : **Docker Compose**, **Nginx** (reverse proxy, Let's Encrypt), UFW, Fail2ban, sauvegardes chiffrées **GPG/AES-256**. Doit aussi s'installer **sur site** (on-premise) chez un grand cabinet.
- **Démonstration en ligne** : même chaîne qu'EDUCORE (GitHub Actions → Docker Hub → Kubernetes/Traefik), **données fictives uniquement** ; la production reste à Dakar (D14).

## 4. Règles à ne jamais enfreindre
1. **Isolation des cabinets** : toute table métier a `cabinet_id` et une **politique RLS** active (`FORCE ROW LEVEL SECURITY`). L'API se connecte avec un rôle PostgreSQL **sans** `BYPASSRLS` et positionne `app.cabinet_id` et `app.user_id` dans **chaque transaction**. Un test d'isolation par table est obligatoire.
2. **Piste d'audit (ISA 230)** : toute opération sensible (connexion, création / modification / suppression de feuille, téléchargement de pièce, visa, export) est journalisée **par trigger PostgreSQL** dans une table **en ajout seul** (`UPDATE` et `DELETE` interdits par trigger et par droits). Jamais de contournement applicatif.
3. **Pièces justificatives** : jamais d'accès public ; URL signée de 15 minutes maximum, générée après contrôle des droits et journalisée.
4. **Visas** : une feuille visée par le dernier niveau est **verrouillée** ; toute réouverture exige un rôle habilité, un motif et laisse une trace.
5. **Montants** en entiers FCFA (`BigInt`) ; jamais de flottants pour l'argent.
6. **Secrets** : jamais dans le code ni dans Git ; `.env` uniquement ; ne lis pas `.env`.
7. **Données personnelles** (loi 2008-12) : minimisation, durée de conservation paramétrable, journal des accès ; aucune donnée réelle de client dans les tests ou le seed.
8. **Pas de code copié du prototype** du client ; pas de dépendance ajoutée sans justification écrite.
9. Sécurité OWASP ASVS niveau 2 comme référence : validation Zod de toutes les entrées, requêtes paramétrées, CSRF, limitation de débit, en-têtes de sécurité.
10. Les **cycles A1–A13**, les trames et questionnaires sont des **données de référentiel** (base + seed), jamais codés en dur dans les écrans.

## 5. Conventions
Code en anglais, interface et documentation en **français**. Dates au format JJ/MM/AAAA, montants avec espace des milliers. Commits Conventional Commits en français. Un module NestJS par domaine (`cabinets`, `missions`, `balances`, `workpapers`, `reviews`, `documents`, `audit-trail`, `exports`…).

## 6. Design
Interface professionnelle, sobre et dense (outil de travail quotidien) : tableaux lisibles, navigation latérale par mission et par cycle, raccourcis clavier, statuts de visa très visibles. Ergonomie calquée sur le prototype du client.

**Charte (M. Gerald Becker, 31/12/2026, D15)** : **bleu canard** (couleur principale), **gris** et **blanc** ; **jaune moutarde** pour l'action principale, l'élément actif, les repères et les survols, jamais en grande surface (D35) ; police **Poppins**, hébergée avec l'application. Couleurs définies une seule fois dans `apps/web/src/app/globals.css`.

## 7. Définition de terminé (chaque module)
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` passent ; tests d'isolation RLS et de piste d'audit à jour.
- [ ] Endpoints documentés dans Swagger ; validation Zod des entrées.
- [ ] Toute nouvelle table : `cabinet_id`, politique RLS, trigger d'audit si sensible, test d'isolation.
- [ ] Comportement conforme au prototype (écarts notés dans `docs/prototype/ECARTS.md`).
- [ ] `PROJECT_STATUS.md`, `CHANGELOG.md`, `docs/modules/NN-nom.md` à jour ; commit.

## 8. Commandes
`docker compose up -d` (PostgreSQL, Redis, MinIO, Mailpit) · `pnpm dev` · `pnpm build` · `pnpm lint` · `pnpm typecheck` · `pnpm test` · `pnpm test:e2e` · `pnpm db:migrate` · `pnpm db:seed`
