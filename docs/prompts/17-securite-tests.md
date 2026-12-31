# Prompt 17 — Sécurité applicative et tests

1. Revue **OWASP ASVS niveau 2** module par module (`docs/securite/ASVS.md` : exigence, statut, preuve).
2. En-têtes de sécurité (CSP stricte, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy), CORS restreint, limitation de débit globale et par route sensible.
3. Analyse des dépendances (`pnpm audit`, Dependabot), analyse statique (Semgrep), recherche de secrets (gitleaks) dans la CI.
4. **Tests d'intrusion légers** : OWASP ZAP sur l'environnement de préproduction, tentatives d'accès inter-cabinets par manipulation d'identifiants, élévation de rôle, accès à une pièce avec URL expirée.
5. Couverture de tests : services métier critiques (import, écarts, visas, report, export) ≥ 80 %.
6. Tests de charge simples (k6) : import de 5 000 lignes, 50 utilisateurs simultanés.
