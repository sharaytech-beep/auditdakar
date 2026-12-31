# Démonstration en ligne (données fictives uniquement)

Même chaîne qu'EDUCORE : push sur `main` → contrôles → images Docker Hub → serveur Kubernetes. Le namespace `audit` contient sa propre base : rien d'autre n'est touché sur le serveur.

## Première mise en ligne

1. **DNS** : `audit.sharay.tech` pointe sur le serveur. Prévoir environ 2 Go de mémoire et 4 Go de disque libres.
2. **GitHub → Settings → Secrets and variables → Actions**
   - Secrets : `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `SERVER_HOST`, `SERVER_USER`, `SERVER_SSH_KEY`
   - Variable : `DEPLOY_ENABLED` = `true`. Les images sont publiées sous `sharaytech/audit-api` et `sharaytech/audit-web`.
3. Quand l'étape « images » est verte, comme pour EDUCORE : copier les fichiers **depuis le PC** (PowerShell, dossier du projet), puis installer **sur le serveur**.

   ```powershell
   ssh root@<IP> mkdir -p /opt/audit
   scp -r infra root@<IP>:/opt/audit/
   ```

   ```bash
   bash /opt/audit/infra/k8s/installer.sh
   ```

   Le script crée les secrets, installe, attend que tout réponde, puis affiche **une seule fois** le mot de passe des comptes de démonstration.

4. Démonstration séparée, e-mails et super admin : `bash /opt/audit/infra/k8s/mise-en-route.sh`. Le script installe
   `audit-demo.sharay.tech` (choix d'un profil, base jetable, remise à neuf à 3 h), reprend sur le serveur la boîte d'envoi
   d'EDUCORE (`immo@sharay.tech`), crée le super admin et ferme les comptes fictifs de la vraie application.

L'étape « deploiement » de GitHub échoue tant que cette installation n'a pas eu lieu. Ensuite, chaque push sur `main` met la démonstration à jour. Une modification de `infra/k8s/audit.yaml` demande en plus de recopier `infra`, puis `kubectl apply -f /opt/audit/infra/k8s/audit.yaml`.
