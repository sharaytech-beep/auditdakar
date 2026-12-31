# Plateforme SaaS d'Audit & Commissariat aux Comptes — kit Claude Code

Application multi-cabinets pour l'audit légal et contractuel selon le **SYSCOHADA révisé**, hébergée à **Dakar** (loi 2008-12, secret professionnel ONECCA).

## Démarrer

1. Ouvrir le dossier dans VS Code, lancer Claude Code à la racine.
2. Copier `.env.example` en `.env`, remplir.
3. `docker compose up -d` (PostgreSQL, Redis, MinIO, Mailpit).
4. `/module 00` (analyse du prototype, après NDA), puis `/module 01`, etc. `/status` pour faire le point, `/verifier` avant un commit important.

## Contenu

```
CLAUDE.md                      Règles du projet (stack, sécurité, RLS, piste d'audit)
PROJECT_STATUS.md              20 modules, planning par semaine, ordre pour une démo rapide
docs/APPEL_OFFRES_ORIGINAL.md  Appel d'offres et CCTP du client
docs/PRD.md                    Cahier des charges structuré par module (+ référentiel des cycles A1-A13)
docs/PLANNING.md               Planning sur 8 semaines
docs/QUESTIONS_CLIENT.md       13 questions avant de chiffrer et de démarrer
docs/prototype/                Relevé du prototype du client (à remplir au module 00)
docs/architecture/             DECISIONS.md (+ ARCHITECTURE.md au module 01)
docs/prompts/                  20 prompts (00 à 19)
docs/securite/                 Revue OWASP ASVS (module 17)
data/                          Balances de test SYSCOHADA N et N-1 (équilibrées)
.claude/                       Commandes /module, /status, /verifier et autorisations
```
