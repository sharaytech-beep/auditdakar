# Guide d'administration système

## 1. Serveur

- Ubuntu 24.04, à Dakar, **dédié**. Conseillé : 4 processeurs, 16 Go de mémoire (ClamAV en prend jusqu'à 4), 200 Go de disque.
- Un domaine qui pointe vers le serveur, un compte SMTP, un stockage distant pour les sauvegardes.

## 2. Installation

En root, avec votre clé SSH déjà en place :

```bash
git clone <dépôt> /opt/audit && cd /opt/audit
PORT_SSH=2222 COMPTE=exploitant bash infra/production/preparer-serveur.sh
```

**Avant de fermer la session**, vérifier dans une autre fenêtre : `ssh -p 2222 exploitant@serveur`.

```bash
sudo bash infra/production/creer-secrets.sh        # crée /etc/audit/audit.env
sudo nano /etc/audit/audit.env                     # DOMAIN, VERSION, SMTP_*, ALERTE_EMAIL, SAUVEGARDE_DISTANTE
sudo rclone config                                 # stockage distant des sauvegardes
sudo bash infra/production/certificat.sh           # démarre tout et obtient le certificat
sudo cp infra/production/audit.cron /etc/cron.d/audit
sudo bash infra/production/sauvegarde.sh           # première sauvegarde
```

Recopier `APP_ENCRYPTION_KEY`, `MINIO_KMS_KEY` et `SAUVEGARDE_PASSPHRASE` dans un coffre **hors du serveur**. Sans elles, une sauvegarde est inutilisable.

Dans la suite :

```bash
dc() { sudo docker compose --env-file /etc/audit/audit.env -f /opt/audit/docker-compose.prod.yml "$@"; }
```

## 3. Inscription des cabinets

Ouverte par défaut. Pour la fermer : `SIGNUP_ENABLED=false` dans `/etc/audit/audit.env`, puis redémarrer l'API. `SIGNUP_NOTICE` affiche un avertissement sur le formulaire (vide : aucun).

1. Le cabinet s'inscrit, confirme son e-mail, puis complète son dossier : identifiants, attestation de l'Ordre, RCCM.
2. À l'envoi du dossier, les super administrateurs reçoivent un e-mail. Le dossier est en tête de **Cabinets inscrits**.
3. Ouvrir le cabinet, vérifier ses pièces, puis **Activer**, **Demander un complément** ou **Refuser**. Le message est envoyé par e-mail et la décision est conservée.
4. L'activation ouvre un essai de 30 jours.

**Formules et paiement** : prix (vide : « Tarif sur demande »), limites, et consignes montrées aux cabinets (numéro Wave, compte bancaire). Un cabinet paie, déclare la référence, puis le super administrateur clique sur **Confirmer** après avoir vu l'argent arriver. La période payée s'ajoute à celle en cours.

Échéance : e-mail 7 jours avant, à l'échéance, puis 15 jours après, quand les dossiers passent en lecture seule. Lecture, téléchargement et export restent toujours possibles. Un cabinet sans formule n'a ni limite ni échéance (installation sur site, accord particulier).

## 4. Super administrateur

```bash
dc exec api node dist/cli/main.js super-admin prenom@cabinet.sn "Prénom Nom"
```

Le mot de passe temporaire s'affiche une seule fois. À la première connexion : application Authenticator, puis nouveau mot de passe. Téléphone perdu et codes de secours épuisés :

```bash
dc exec api node dist/cli/main.js reinitialiser-2fa prenom@cabinet.sn
```

Mot de passe oublié (un nouveau mot de passe temporaire s'affiche, le compte est déverrouillé) :

```bash
dc exec api node dist/cli/main.js mot-de-passe prenom@cabinet.sn
```

## 5. Ajouter un cabinet

Écran **Plateforme** → créer le cabinet avec l'adresse de son administrateur. Celui-ci reçoit une invitation valable 72 h, puis invite ses collaborateurs. Le super administrateur ne voit aucun dossier d'audit.

## 6. Mettre à jour

```bash
cd /opt/audit && sudo git pull && sudo bash infra/production/mettre-a-jour.sh <version>
```

Le script sauvegarde, applique les migrations et redémarre (moins d'une minute d'arrêt en général). En cas d'échec, relancer `dc up -d` remet l'ancienne version ; si une migration avait déjà modifié la base, restaurer la sauvegarde faite au début.

## 7. Sauvegardes

Chaque nuit à 2 h 30 : base et pièces, chiffrées (GPG, AES-256), relues, envoyées à distance. 30 quotidiennes et 12 mensuelles.

### Restaurer

1. Récupérer la sauvegarde : `sudo rclone copy distant:audit-sauvegardes/quotidiennes/<date> /var/backups/audit/quotidiennes/<date>`
2. Lancer : `sudo bash infra/production/restauration.sh /var/backups/audit/quotidiennes/<date>` et taper `RESTAURER`.
3. Se connecter, ouvrir une pièce, puis **Piste d'audit → Vérifier l'intégrité**.
4. Supprimer l'état précédent seulement après vérification (son nom est affiché par le script).

Serveur perdu : refaire l'étape 2 (Installation) avec les **anciennes** clés dans `audit.env`, puis restaurer. À répéter tous les trimestres sur la préproduction ; la CI le fait à chaque modification du code.

## 8. Surveillance

Toutes les 5 minutes : application, conteneurs, disque (85 %), certificat (15 jours), sauvegarde (27 h). Un e-mail au début et à la fin de chaque incident. Compléter par une surveillance **extérieure** de `https://<domaine>/api/v1/health` : un serveur éteint ne peut pas envoyer d'alerte.

## 9. Incidents courants

| Symptôme                                | Action                                                                        |
| --------------------------------------- | ----------------------------------------------------------------------------- |
| Site inaccessible                       | `dc ps`, puis `dc logs --tail 100 nginx api`                                  |
| « 502 »                                 | L'API ne démarre pas : `dc logs api migrate`                                  |
| Pièces bloquées en « Analyse en cours » | `dc ps clamav` ; il lui faut quelques minutes et 4 Go de mémoire au démarrage |
| E-mails non reçus                       | Vérifier `SMTP_*`, puis `dc logs api`                                         |
| Compte verrouillé                       | Se lève seul ; sinon l'administrateur du cabinet réinitialise la 2FA          |
| Adresse bloquée                         | `sudo fail2ban-client unban <adresse>`                                        |
| Rupture de la piste d'audit             | Ne rien modifier, isoler le serveur, comparer avec les sauvegardes distantes  |

## 10. Changer les secrets

| Secret                       | Méthode                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------- |
| SMTP                         | Modifier `audit.env`, puis `dc up -d`                                                             |
| Base (`app_user`)            | `dc exec db psql -U postgres -c "\password app_user"`, reporter dans `audit.env`, puis `dc up -d` |
| Redis, compte MinIO de l'API | Modifier `audit.env`, puis `dc up -d`                                                             |
| `SAUVEGARDE_PASSPHRASE`      | Modifier ; **garder l'ancienne** pour les anciennes sauvegardes                                   |
| `APP_ENCRYPTION_KEY`         | Ne pas changer : toutes les applications Authenticator seraient à réactiver                       |
| `MINIO_KMS_KEY`              | Ne jamais changer : les pièces deviendraient illisibles                                           |

## 11. Installation sur site (grand cabinet)

Même procédure. Sans accès depuis Internet, remplacer `certificat.sh` : déposer `fullchain.pem` et `privkey.pem` de l'autorité interne dans `/etc/audit/tls`, retirer sa ligne du cron, puis `dc up -d nginx`. Prévoir un accès sortant vers les signatures ClamAV et le registre des images, ou importer celles-ci avec `docker load`.

## 12. Préproduction

Un second serveur, installé de la même façon, avec ses propres secrets et des données fictives (`dc exec api node dist/cli/main.js demo`). Toute mise à jour y passe d'abord.
