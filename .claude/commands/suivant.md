---
description: Enchaîne le prochain module à faire (mode intensif)
---

1. Lis `CLAUDE.md` et `PROJECT_STATUS.md` ; repère le premier module au statut ⬜ (ordre : 01 à 19, le 00 seulement si `docs/prototype/` contient l'accès ou des captures).
2. Lis son prompt dans `docs/prompts/` et les parties du PRD et du relevé du prototype qui le concernent.
3. Passe-le en 🟡 dans `PROJECT_STATUS.md`, annonce le plan en 5 lignes maximum, puis réalise-le entièrement.
4. Exécute la « Définition de terminé » : lint, typecheck, tests (dont isolation RLS et piste d'audit). Corrige jusqu'à ce que tout passe ; ne marque jamais ✅ un module dont les tests échouent.
5. Mets à jour `PROJECT_STATUS.md` (✅ + date), `CHANGELOG.md`, `docs/modules/NN-nom.md`, puis commit.
6. Termine par une ligne : « Module NN terminé. Prochain : NN — nom. Lance /suivant. »
