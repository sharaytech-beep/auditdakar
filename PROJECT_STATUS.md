# État du projet — Plateforme SaaS d'Audit

Dernière mise à jour : 2026-12-31 (kit initial).

## Modules (20)

| #   | Module                                        | Planning client | Statut | Notes               |
| --- | --------------------------------------------- | --------------- | ------ | ------------------- |
| 00  | Analyse du prototype du client                | S1              | ⬜     | Après NDA           |
| 01  | Initialisation du monorepo (Next.js + NestJS) | S1              | ⬜     |                     |
| 02  | Base multi-cabinets et isolation RLS          | S1              | ⬜     | Fondation sécurité  |
| 03  | Authentification et 2FA                       | S1-S2           | ⬜     |                     |
| 04  | Cabinets, utilisateurs et rôles               | S2              | ⬜     |                     |
| 05  | Référentiel SYSCOHADA révisé, cycles A1-A13   | S2              | ⬜     | Cycles du prototype |
| 06  | Clients audités, mandats et missions          | S2-S3           | ⬜     |                     |
| 07  | Dossier permanent                             | S3              | ⬜     |                     |
| 08  | Dossier annuel et feuilles de travail         | S3-S4           | ⬜     |                     |
| 09  | Import de balances                            | S4              | ⬜     |                     |
| 10  | Feuilles maîtresses N / N-1                   | S4              | ⬜     |                     |
| 11  | GED chiffrée                                  | S5              | ⬜     |                     |
| 12  | Notes de revue et visas                       | S5              | ⬜     |                     |
| 13  | Piste d'audit inaltérable (ISA 230)           | S5-S6           | ⬜     |                     |
| 14  | Report N → N+1                                | S6              | ⬜     |                     |
| 15  | États de synthèse et tableaux de bord         | S6              | ⬜     |                     |
| 16  | Clôture, export ZIP, archivage                | S6-S7           | ⬜     |                     |
| 17  | Sécurité applicative et tests                 | S7              | ⬜     |                     |
| 18  | Déploiement souverain à Dakar                 | S7-S8           | ⬜     |                     |
| 19  | Documentation, dossier CDP, transfert         | S8              | ⬜     |                     |

Légende : ⬜ à faire · 🟡 en cours · ✅ terminé · ⛔ bloqué

## Mode intensif : enchaîner les 20 modules

Commande **`/suivant`** : Claude Code prend le prochain module « à faire », le réalise, vérifie la Définition de terminé, met à jour ce fichier, fait le commit, puis annonce le suivant. À relancer jusqu'au module 19.

Ordre : 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08 → 09 → 10 → 11 → 12 → 13 → 14 → 15 → 16 → 17 → 18 → 19 (le 00 dès que le prototype est accessible).

Points de contrôle à ne pas sauter (ils protègent tout le reste) : tests d'isolation RLS (02), 2FA (03), refus d'`UPDATE`/`DELETE` sur la piste d'audit (13). Les modules 18 et 19 nécessitent l'accès au serveur de Dakar.

## Bugs connus

—

## Prochaines tâches

1. Signer le NDA, obtenir l'accès au prototype, lancer `/module 00`.
2. Envoyer `docs/QUESTIONS_CLIENT.md`.
