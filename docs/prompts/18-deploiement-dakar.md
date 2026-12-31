# Prompt 18 — Déploiement souverain à Dakar

1. Images Docker de production (multi-étapes, utilisateur non root), `docker-compose.prod.yml` : web, api, worker, PostgreSQL, Redis, MinIO, Nginx.
2. **Serveur** (VPS Linux situé à Dakar) : utilisateur dédié, **SSH sur port personnalisé, clé uniquement**, **UFW** (80, 443, port SSH), **Fail2ban** (SSH, Nginx), mises à jour de sécurité automatiques, synchronisation horaire.
3. **Nginx** reverse proxy, **Let's Encrypt** (renouvellement automatique), HSTS, CSP, compression, limites de taille.
4. **Sauvegardes** : script cron quotidien — `pg_dump` + synchronisation MinIO, **chiffrés GPG (AES-256)**, envoyés vers un espace distant, rotation (30 jours + 12 mensuelles) ; **restauration testée et chronométrée**.
5. Surveillance : disponibilité, espace disque, certificats, échecs de sauvegarde ; alertes e-mail.
6. Environnement de **préproduction** identique ; procédure de mise à jour sans perte de données (migrations).
7. Variante **on-premise** documentée (installation chez un grand cabinet).

## Démonstration en ligne (D14) — peut être faite dès que le module 04 est terminé
Même méthode qu'EDUCORE (voir son `DEPLOYMENT.md` et `infrastructure/k8s/`) : push sur `main` → vérifications GitHub Actions → images Docker Hub → SSH → `kubectl set image`. Namespace réservé à ce projet, Traefik + cert-manager pour le HTTPS, secrets créés sur le serveur et jamais dans le dépôt, base et comptes PostgreSQL séparés, Redis et MinIO dans le namespace.
- **Données fictives uniquement** : aucune balance, pièce ou donnée réelle d'un cabinet ou de ses clients.
- Les mêmes images Docker servent à la démonstration et à la production de Dakar.
- Cette démonstration ne remplace ni la préproduction ni la production décrites ci-dessus.
