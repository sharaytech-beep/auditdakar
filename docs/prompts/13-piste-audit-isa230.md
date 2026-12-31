# Prompt 13 — Piste d'audit inaltérable (ISA 230)

1. Table `audit_log` : identifiant, horodatage (serveur), `cabinet_id`, `user_id`, action, objet (type + id), valeurs avant / après (JSON), adresse IP, agent, **empreinte chaînée** (`hash = sha256(hash_précédent || contenu)` par cabinet).
2. **Triggers PostgreSQL** `AFTER INSERT/UPDATE/DELETE` sur toutes les tables sensibles (feuilles, diligences, notes, visas, pièces, missions, membres) ; événements applicatifs (connexion, téléchargement, export) insérés par une fonction SQL dédiée.
3. **Ajout seul** : `REVOKE UPDATE, DELETE, TRUNCATE` pour tous les rôles applicatifs + trigger `BEFORE UPDATE OR DELETE` qui lève une exception. Test qui prouve l'échec.
4. **Vérification d'intégrité** : commande et écran qui recalculent la chaîne d'empreintes et signalent toute rupture.
5. Consultation filtrée (mission, utilisateur, action, période) pour l'associé et l'administrateur du cabinet ; export.
6. RLS aussi sur `audit_log` (un cabinet ne voit que son journal).
