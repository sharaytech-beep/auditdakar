# Module 04 — Cabinets, utilisateurs et rôles

**Fait** : Plateforme (créer, suspendre un cabinet), utilisateurs, matrice des droits unique. Inscription libre d'un cabinet, confirmée par e-mail (D30) : l'inscrit devient administrateur.

**Où** : `src/cabinets`, `src/auth` (`/auth/signup`), page `/inscription`, `packages/shared/src/permissions.ts`

**Limites** : Logo du cabinet : PNG ou JPEG, 300 Ko. Le numéro à l'Ordre est déclaratif : aucun contrôle automatique.

## Inscription analysée et abonnement (D36)

**Fait** : dossier d'inscription avec pièces, décision de la plateforme, essai de 30 jours, trois formules modifiables, paiements déclarés puis confirmés, limites de collaborateurs et de missions, rappels par e-mail, lecture seule après l'échéance, associé signataire qui gère aussi les comptes.

**Où** : `apps/api/src/subscriptions`, `packages/shared/src/subscription.ts`, migration `20270101000100_abonnements`, écrans `activation`, `abonnement`, `plateforme` et `components/pricing.tsx`.

**Sécurité** : le trigger `guard_cabinet` et les politiques RLS empêchent un cabinet de s'activer, de prolonger son abonnement ou de confirmer un paiement, même en SQL direct. Chaque pièce ouverte par la plateforme est journalisée.

**Limites** : pas de paiement en ligne automatique (contrat avec un prestataire nécessaire). Les pièces d'un dossier refusé ne sont pas effacées automatiquement. La limite de missions compte les missions ouvertes depuis le 1er janvier.
