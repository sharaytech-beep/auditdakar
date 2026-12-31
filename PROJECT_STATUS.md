# État du projet — Plateforme SaaS d'Audit

Dernière mise à jour : 2026-12-31. « ✅ » = fait et testé **selon le CCTP et le PRD** ; la conformité au prototype reste à vérifier (module 00).

## Modules (20)

| #   | Module                                        | Planning client | Statut | Notes                                                                                                 |
| --- | --------------------------------------------- | --------------- | ------ | ----------------------------------------------------------------------------------------------------- |
| 00  | Analyse du prototype du client                | S1              | ⛔     | Bloqué : NDA et accès au prototype                                                                    |
| 01  | Initialisation du monorepo (Next.js + NestJS) | S1              | ✅     | Sans Bull Board                                                                                       |
| 02  | Base multi-cabinets et isolation RLS          | S1              | ✅     | Test d'isolation sur toutes les tables                                                                |
| 03  | Authentification et 2FA                       | S1-S2           | ✅     | Liste de mots compromis à agrandir                                                                    |
| 04  | Cabinets, utilisateurs et rôles               | S2              | ✅     |                                                                                                       |
| 05  | Référentiel SYSCOHADA révisé, cycles A1-A13   | S2              | 🟡     | Reste : contrôle du plan comptable (source officielle), trames du client, écran des trames du cabinet |
| 06  | Clients audités, mandats et missions          | S2-S3           | ✅     |                                                                                                       |
| 07  | Dossier permanent                             | S3              | ✅     |                                                                                                       |
| 08  | Dossier annuel et feuilles de travail         | S3-S4           | ✅     |                                                                                                       |
| 09  | Import de balances                            | S4              | ✅     | 5 000 lignes en 1,2 s                                                                                 |
| 10  | Feuilles maîtresses N / N-1                   | S4              | ✅     |                                                                                                       |
| 11  | GED chiffrée                                  | S5              | 🟡     | Testé en stockage local ; reste : MinIO et ClamAV réels                                               |
| 12  | Notes de revue et visas                       | S5              | ✅     |                                                                                                       |
| 13  | Piste d'audit inaltérable (ISA 230)           | S5-S6           | ✅     |                                                                                                       |
| 14  | Report N → N+1                                | S6              | ✅     |                                                                                                       |
| 15  | États de synthèse et tableaux de bord         | S6              | ✅     |                                                                                                       |
| 16  | Clôture, export ZIP, archivage                | S6-S7           | ✅     |                                                                                                       |
| 17  | Sécurité applicative et tests                 | S7              | 🟡     | Reste : ZAP et 50 utilisateurs, sur la préproduction                                                  |
| 18  | Déploiement souverain à Dakar                 | S7-S8           | 🟡     | Fichiers écrits, installation bloquée par MinIO (voir Bugs connus)                                    |
| 19  | Documentation, dossier CDP, transfert         | S8              | 🟡     | Rédigé ; reste : captures du guide, relecture CDP, session de transfert                               |

Légende : ⬜ à faire · 🟡 en cours · ✅ terminé · ⛔ bloqué

## Mode intensif : enchaîner les 20 modules

Commande **`/suivant`** : Claude Code prend le prochain module « à faire », le réalise, vérifie la Définition de terminé, met à jour ce fichier, fait le commit, puis annonce le suivant. À relancer jusqu'au module 19.

Ordre : 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08 → 09 → 10 → 11 → 12 → 13 → 14 → 15 → 16 → 17 → 18 → 19 (le 00 dès que le prototype est accessible).

Points de contrôle à ne pas sauter (ils protègent tout le reste) : tests d'isolation RLS (02), 2FA (03), refus d'`UPDATE`/`DELETE` sur la piste d'audit (13). Les modules 18 et 19 nécessitent l'accès au serveur de Dakar.

## Bugs connus

- **La production ne s'installe pas encore** : MinIO a archivé son projet et retiré ses images Docker. `docker-compose.prod.yml`, `docker-compose.yml` et `infra/k8s/audit.yaml` les demandent toujours. Tant que ce n'est pas réglé, l'installation, l'antivirus, le stockage S3, la sauvegarde et la restauration n'ont **jamais été exécutés avec les vrais services**.

## Prochaines tâches

1. Signer le NDA, voir le prototype, corriger les écarts (`docs/prototype/ECARTS.md`).
2. Relire les décisions D12 à D25 avec le client (`docs/architecture/DECISIONS.md`).
3. Fournir : plan comptable officiel, trames, serveur de Dakar, domaine, SMTP, stockage des sauvegardes.
4. Passer le dépôt GitHub en privé, puis y ajouter l'appel d'offres, les questions client et le planning.
5. Mettre la démonstration en ligne (`docs/livrables/DEMONSTRATION_EN_LIGNE.md`).
