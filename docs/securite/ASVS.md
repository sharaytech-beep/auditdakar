# Revue OWASP ASVS niveau 2

Auto-évaluation du 31/12/2026, à confirmer par un test d'intrusion externe avant la mise en production.
Légende : ✅ en place et testé · 🟡 partiel · ⬜ à faire.

| Domaine                 | Mesure                                                                                           | État                                                | Preuve                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Mots de passe           | argon2id, 12 caractères minimum, refus des mots courants et de ceux tirés du nom ou de l'adresse | 🟡                                                  | `auth/passwords.ts` ; la liste hors ligne est courte, à remplacer par une grande liste de mots compromis |
| Double authentification | Obligatoire ; code TOTP non rejouable ; super admin : Authenticator seulement                    | ✅                                                  | `auth.spec.ts`, `parcours.spec.ts`                                                                       |
| Force brute             | Verrouillage après 5 échecs, limite par route, Nginx, Fail2ban                                   | ✅ API · 🟡 Fail2ban non essayé sur un vrai serveur | `auth.spec.ts`, `preparer-serveur.sh`                                                                    |
| Sessions                | Jeton aléatoire stocké haché, `httpOnly`, `SameSite=strict`, renouvelé après la 2FA, révocable   | ✅                                                  | `auth.spec.ts`, `dossier.spec.ts`                                                                        |
| Contrôle d'accès        | RLS forcée, rôles par cabinet et par mission, 404 hors périmètre                                 | ✅                                                  | `isolation.spec.ts`, `mission.spec.ts`                                                                   |
| Entrées                 | Zod strict sur chaque route ; requêtes paramétrées                                               | ✅                                                  | `core/http.ts`                                                                                           |
| XSS                     | Texte riche stocké en blocs, jamais en HTML ; React échappe ; CSP                                | 🟡                                                  | `'unsafe-inline'` reste nécessaire à Next.js sans nonce                                                  |
| CSRF                    | `SameSite=strict` + en-tête obligatoire                                                          | ✅                                                  | `auth.spec.ts`                                                                                           |
| Fichiers                | Types autorisés, signature contrôlée, macros refusées, antivirus, lien signé de 15 min           | ✅                                                  | `mission.spec.ts`, `tests/fumee`                                                                         |
| Chiffrement             | TLS 1.2+, SSE-S3, secrets TOTP en AES-256-GCM, sauvegardes GPG AES-256                           | ✅                                                  | `nginx.conf.template`, `sauvegarde.sh`                                                                   |
| Journal                 | Ajout seul, chaîné, vérifiable ; ni mot de passe ni jeton                                        | ✅                                                  | `mission.spec.ts`                                                                                        |
| Erreurs                 | Format unique, sans détail interne                                                               | ✅                                                  | `ProblemFilter`                                                                                          |
| En-têtes                | CSP, HSTS, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy                         | ✅                                                  | CI, travail « production »                                                                               |
| Dépendances             | Audit bloquant (élevé), Dependabot, Semgrep, gitleaks                                            | ✅                                                  | CI, travail « securite »                                                                                 |
| Test d'intrusion        | OWASP ZAP sur la préproduction, puis audit externe                                               | ⬜                                                  | Nécessite la préproduction                                                                               |

## Limites assumées

- **Limite de débit en mémoire** : valable pour une seule instance de l'API (cas prévu). Plusieurs instances : la passer dans Redis.
- **Administrateur du serveur** : une personne qui a tous les droits sur le serveur peut lire la base. Restreindre les accès SSH et garder les clés dans un coffre.
- **Fin de la chaîne d'audit** : un superutilisateur PostgreSQL pourrait couper les dernières lignes et tout recalculer. Les copies distantes quotidiennes permettent de le détecter.
- **MinIO** : l'éditeur ne publie plus d'images communautaires. La version utilisée est figée, n'est jamais exposée sans lien signé, et son remplacement est à prévoir (D22).

## Charge

Import de 5 000 lignes : 1,2 s sur le PC de développement (exigence : 10 s), contrôlé à chaque passage de la CI. Le test à 50 utilisateurs simultanés reste à faire sur la préproduction, seul endroit où il est représentatif.
