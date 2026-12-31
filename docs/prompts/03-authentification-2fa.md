# Prompt 03 — Authentification et 2FA

1. Inscription par invitation (lien à usage unique, 72 h), connexion e-mail + mot de passe (**argon2id**), politique de mot de passe (longueur ≥ 12, vérification contre une liste de mots de passe compromis hors ligne).
2. **2FA obligatoire** : TOTP (QR code, application Authenticator) ou code par e-mail (6 chiffres, 10 min) ; **codes de secours** à usage unique ; réinitialisation de la 2FA par l'administrateur du cabinet (journalisée).
   **Super admin de la plateforme (D13)** : TOTP par application Authenticator **seul** ; le code par e-mail lui est refusé côté API. Activation (QR code + codes de secours) imposée à la première connexion, avant tout autre écran. En cas de perte du téléphone : codes de secours, sinon réinitialisation par une commande sur le serveur, journalisée. Secret TOTP chiffré en base.
3. Sessions côté serveur (table `sessions`), cookie httpOnly, Secure, SameSite=strict, expiration glissante, déconnexion de tous les appareils, liste des sessions actives.
4. Protection : limitation de débit et **verrouillage temporaire** après 5 échecs, alerte e-mail de connexion depuis un nouvel appareil, CSRF.
5. Choix d'un cabinet à la connexion si l'utilisateur appartient à plusieurs cabinets ; positionnement du contexte RLS.
6. Journalisation de chaque connexion, échec, activation et réinitialisation de 2FA (sera branchée sur la piste d'audit au module 13 ; prévoir l'événement dès maintenant).

Tests : parcours complet avec TOTP simulé ; verrouillage ; un utilisateur sans 2FA ne peut accéder à rien ; le super admin ne peut ni choisir ni utiliser le code par e-mail.
