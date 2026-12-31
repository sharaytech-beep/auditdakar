---
description: Vérification complète avant un commit important ou une livraison
---

1. `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:e2e`.
2. Tests d'isolation RLS sur toutes les tables ; tentative d'`UPDATE`/`DELETE` sur `audit_log` (doit échouer) ; vérification de la chaîne d'empreintes.
3. URL signée de pièce : expiration ≤ 15 min et accès journalisé.
4. `pnpm audit`, gitleaks : aucun secret ni vulnérabilité critique.
5. Rapport court : ce qui passe, ce qui échoue, priorités.
