# Prompt 04 — Cabinets, utilisateurs et rôles

1. **Administration de la plateforme** : création d'un cabinet (raison sociale, numéro d'inscription à l'Ordre, pays OHADA, adresse, logo), premier administrateur invité, suspension.
   Compte **super admin** créé par une commande sur le serveur (mot de passe temporaire affiché une seule fois), jamais de compte par défaut. Il gère les cabinets, sans accès au contenu de leurs dossiers d'audit.
2. **Administration du cabinet** : paramètres, utilisateurs (inviter, désactiver, changer de rôle global), politique de conservation des dossiers.
3. **Rôles** : globaux (`ADMIN_CABINET`, `ASSOCIE`, `CHEF_MISSION`, `AUDITEUR`, `REVISEUR_INDEPENDANT`) et **par mission** (module 06). Matrice des autorisations issue de `docs/prototype/ROLES_VISAS.md`, codée **une seule fois** dans `packages/shared/permissions.ts` et appliquée côté API (guard NestJS) et côté interface (affichage).
4. Écrans : liste des utilisateurs, fiche, invitations en attente, journal des actions d'administration.

Tests : chaque rôle n'accède qu'à ce que permet la matrice (tests paramétrés).
