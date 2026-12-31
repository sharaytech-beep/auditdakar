# Prompt 11 — GED chiffrée des pièces justificatives

1. Stockage **MinIO** avec **chiffrement côté serveur (SSE)** activé et vérifié ; buckets privés ; clés d'objet non devinables.
2. Téléversement par **URL présignée** (taille max, types autorisés), **analyse antivirus ClamAV** en tâche de fond avant mise à disposition, empreinte SHA-256.
3. Téléchargement uniquement par **URL signée de 15 minutes maximum**, générée après vérification des droits ; **chaque génération est journalisée** (piste d'audit).
4. Rattachement des pièces aux feuilles, diligences, éléments du dossier permanent ; versions ; aperçu PDF et images.
5. Suppression logique seulement (avec motif, journalisée) ; suppression physique selon la politique de conservation.
