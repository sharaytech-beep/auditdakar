# Prompt 00 — Analyse du prototype du client

À faire dès que l'accès au prototype est disponible (après signature du NDA). Aucun code dans ce module. **Si l'accès n'est pas encore là, passer directement au module 01** et faire ce module en parallèle : les écarts seront appliqués comme données de référentiel (module 05) et ajustements d'écrans.

1. Parcourir le prototype écran par écran avec le développeur (captures dans `docs/prototype/captures/`).
2. Rédiger `docs/prototype/ECRANS.md` (écrans, champs, actions, enchaînements), `CYCLES.md` (structure exacte A1–A13, sous-sections, questionnaires, diligences types), `ROLES_VISAS.md` (matrice rôle × action, circuits de visa), `ETATS.md` (états de synthèse, documents générés).
3. Comparer avec `docs/PRD.md` : écrire `docs/prototype/ECARTS.md` (ce que le prototype ajoute, ce qui manque, questions pour le client) et mettre à jour le PRD si le client valide.
4. Produire `data/referentiel/cycles.json` et `data/referentiel/trames/*.json` à partir du relevé (seront chargés au module 05).
5. Réévaluer le planning (`docs/PLANNING.md`) si le périmètre réel diffère.

**Règle** : on relève le comportement ; on ne copie jamais le code du prototype.
