# Démonstration en ligne (données fictives uniquement)

Même chaîne qu'EDUCORE : push sur `main` → contrôles → images Docker Hub → serveur Kubernetes. Le namespace `audit` contient sa propre base : rien d'autre n'est touché sur le serveur.

## Première mise en ligne

1. **Domaine** : `audit.sharay.tech` est une hypothèse. L'adapter dans `infra/k8s/audit.yaml`, puis créer l'enregistrement DNS.
2. **Mémoire** : prévoir environ 2 Go libres (surtout ClamAV) : `free -h`.
3. **GitHub → Settings → Secrets and variables → Actions**
   - Secrets : `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `SERVER_HOST`, `SERVER_USER`, `SERVER_SSH_KEY`
   - Les images sont attendues sous `sharaytech/audit-api` et `sharaytech/audit-web`. Les rendre privées sur Docker Hub impose un `imagePullSecret`.
4. **Sur le serveur**, avec le dossier `infra/` copié dans `/opt/audit/infra` :
   ```bash
   bash /opt/audit/infra/k8s/creer-secrets.sh
   kubectl apply -f /opt/audit/infra/k8s/audit.yaml
   ```
5. **GitHub → Variables** : `DEPLOY_ENABLED` = `true`, puis relancer le workflow. Les pods de l'API et du site démarrent quand leurs images existent.
6. Données fictives et comptes de démonstration (mot de passe affiché une seule fois) :
   ```bash
   kubectl -n audit exec deployment/audit-api -c api -- node dist/cli/main.js demo
   ```
