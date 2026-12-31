# Module 03 — Authentification et 2FA

**Fait** : Invitation (72 h), argon2id, TOTP ou e-mail, codes de secours, sessions révocables, verrouillage, alerte de nouvel appareil.

**Où** : `src/auth`

**Limites** : Liste de mots de passe compromis courte. Perte du téléphone d'un super admin : `node dist/cli/main.js reinitialiser-2fa <e-mail>`.
