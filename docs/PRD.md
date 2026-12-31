# PRD — Plateforme SaaS d'Audit & Commissariat aux Comptes

Version 0.1 — 31 décembre 2026, établie à partir de l'appel d'offres et du CCTP du client (`APPEL_OFFRES_ORIGINAL.md`). À compléter après examen du prototype (`docs/prototype/`).

## 1. Contexte et objectif
Solution numérique pour les cabinets d'expertise comptable et de commissariat aux comptes de l'espace OHADA. Un prototype a validé l'ergonomie, les écrans et les règles métier. L'objectif est l'**application finale sur mesure**, déployée sur un **serveur situé à Dakar**, conforme à la **loi 2008-12 (CDP)** et au **secret professionnel (ONECCA)**, avec **cession intégrale du code** au client.

## 2. Utilisateurs et rôles
- **Administrateur de la plateforme** (éditeur) : création des cabinets, supervision technique, sans accès au contenu des dossiers.
- **Administrateur de cabinet** : utilisateurs, paramètres du cabinet.
- Rôles **globaux** et **par mission** : **Associé signataire**, **Chef de mission**, **Auditeur**, **Réviseur indépendant (EQCR)**.

## 3. Modules fonctionnels

### 3.1 Multi-cabinets et administration (modules 02 à 04)
Espaces cabinets indépendants (inscription ou création par l'administrateur de la plateforme), utilisateurs par cabinet, rôles globaux et par mission, **2FA obligatoire** (TOTP ou e-mail), politique de mots de passe, sessions et appareils, verrouillage après tentatives.

### 3.2 Référentiel SYSCOHADA révisé (module 05)
Plan comptable général SYSCOHADA révisé intégré, versionné ; **cycles A1 à A13** et leurs trames, questionnaires et diligences types (structure exacte issue du prototype) ; règles de rattachement comptes → cycles (préfixe le plus long), personnalisables par cabinet.

### 3.3 Clients audités et mandats (module 06)
Entités auditées (raison sociale, forme, RCCM, NINEA, secteur, dirigeants), **mandats** légaux et contractuels (date de nomination, durée, exercices couverts), **missions** par exercice (dates, équipe et rôles, seuil de signification, seuil de planification, seuil d'anomalies insignifiantes, calendrier).

### 3.4 Dossier permanent (module 07)
Statuts, organigramme, contrats clés, procès-verbaux d'assemblées, autres pièces permanentes, avec versions et dates de validité.

### 3.5 Dossier annuel et feuilles de travail (module 08)
Cycles A1 à A13 ; pour chaque feuille de travail : diligences (fait / non applicable / constat), questionnaires, conclusions, références croisées, pièces justificatives rattachées, état d'avancement.

### 3.6 Import de balances (module 09)
Import de balances générales **Excel (.xlsx) ou CSV** pour N et N-1, assistant de correspondance des colonnes, contrôles (équilibre débit = crédit, comptes inconnus, doublons, format), rattachement automatique aux cycles, réimport avec comparaison.

### 3.7 Feuilles maîtresses (module 10)
Par cycle : comptes, soldes N et N-1, **écarts en valeur et en %**, écarts significatifs mis en évidence selon les seuils de la mission, totaux par cycle et contrôle avec la balance, commentaires d'analyse, export Excel.

### 3.8 GED chiffrée (module 11)
Pièces justificatives sur **MinIO chiffré**, accès par **URLs signées ≤ 15 min**, contrôle de type et taille, analyse antivirus (ClamAV), versions, aperçu, journalisation de chaque téléchargement.

### 3.9 Notes de revue et visas (module 12)
Notes de revue rattachées à une feuille ou à une ligne (**Ouvert / Répondu / Clôturé**), réponses, relances ; **circuit de visa à double ou triple niveau** (Auditeur → Chef de mission → Associé ; EQCR selon la mission) ; verrouillage après le dernier visa ; réouverture motivée et tracée.

### 3.10 Piste d'audit ISA 230 (module 13)
Journal **en ajout seul** alimenté par **triggers PostgreSQL** (connexion, création / modification / suppression de feuille, téléchargement de pièce, visa, export…), avec horodatage, utilisateur, cabinet, objet, valeurs avant / après ; consultation filtrée ; chaînage par empreinte (hash) pour prouver l'intégrité ; export.

### 3.11 Report N → N+1 (module 14)
Création de l'exercice suivant en dupliquant la structure du dossier permanent et les trames récurrentes ; reprise de la balance N comme N-1 ; points ouverts reportés au choix.

### 3.12 États de synthèse et tableau de bord (module 15)
États de synthèse définis par le prototype (ex. synthèse des anomalies, avancement par cycle, points ouverts), tableau de bord par mission et par cabinet.

### 3.13 Clôture, export et réversibilité (module 16)
Clôture de mission (contrôles : toutes les feuilles visées, notes clôturées) ; **export ZIP structuré** (arborescence, feuilles en **PDF/Excel**, pièces, historique des visas et extrait de la piste d'audit) ; archivage et conservation paramétrable.

## 4. Exigences non fonctionnelles
- **Sécurité** : RLS sur toutes les tables métier ; 2FA ; OWASP ; chiffrement en transit (TLS) et au repos (MinIO SSE, sauvegardes GPG) ; journalisation ; limitation de débit.
- **Hébergement souverain** : VPS Linux à Dakar, Docker Compose, Nginx + Let's Encrypt, HSTS, CSP, UFW (80, 443, SSH sur port personnalisé par clé uniquement), Fail2ban ; installation on-premise possible.
- **Sauvegardes** : script quotidien (cron) — dump PostgreSQL + synchronisation MinIO, chiffrés, transférés vers un espace distant ; restauration testée et documentée.
- **Performance** : import d'une balance de 5 000 lignes < 10 s ; feuille maîtresse < 1 s ; export ZIP en tâche de fond.
- **Disponibilité** : surveillance et alertes.

## 5. Livrables contractuels (CCTP §5)
1. Code source complet sur le dépôt Git privé du client.
2. Production opérationnelle et sécurisée sur le VPS à Dakar.
3. Guide d'administration système (déploiement, mise à jour, restauration).
4. **Dossier d'architecture technique et de sécurité** pour la CDP.
5. Transfert de compétences (4 heures) et garantie corrective de 12 mois.

## 6. Critères d'acceptation globaux
1. Un utilisateur du cabinet A ne peut lire ni modifier aucune donnée du cabinet B, ni par l'interface, ni par l'API, ni en forçant des identifiants (tests automatisés).
2. Une tentative d'`UPDATE` ou de `DELETE` sur la piste d'audit échoue, même avec le rôle applicatif.
3. Une URL de pièce expire après 15 minutes et chaque accès est journalisé.
4. Import de `data/balance_N.csv` et `data/balance_N-1.csv` : balance équilibrée, comptes rattachés, écarts justes.
5. Une feuille visée par l'associé ne peut plus être modifiée sans réouverture motivée.
6. Report N → N+1 et export ZIP d'une mission clôturée conformes au §3.11 et §3.13.
7. Restauration complète depuis une sauvegarde chiffrée réussie et chronométrée.

## Annexe A — Référentiel des cycles A1 à A13 (livré par défaut, paramétrable par cabinet)
| Cycle | Intitulé | Comptes SYSCOHADA (préfixes) |
|---|---|---|
| A1 | Organisation, contrôle interne | — |
| A2 | Capitaux propres | 10, 11, 12, 13 |
| A3 | Provisions et emprunts | 14 à 19 |
| A4 | Immobilisations et amortissements | 20 à 29 |
| A5 | Stocks | 3 |
| A6 | Fournisseurs et achats | 40, 60 |
| A7 | Clients et ventes | 41, 70, 71 |
| A8 | Personnel | 42, 43, 66 |
| A9 | État, impôts et taxes | 44, 64, 89 |
| A10 | Trésorerie | 5 |
| A11 | Autres charges et produits | 61, 62, 63, 65, 67, 68, 69, 72 à 79, 8 (sauf 89) |
| A12 | Débiteurs et créditeurs divers | 45 à 49 |
| A13 | Synthèse, événements postérieurs, rapport | — |

Règle : préfixe le plus long. Le référentiel est une donnée en base : intitulés, comptes et trames s'ajustent sans code (module 05), y compris pour reprendre à l'identique la structure du prototype du client. Fichiers de test : `data/balance_N.csv` et `data/balance_N-1.csv` (35 comptes, équilibrées).
