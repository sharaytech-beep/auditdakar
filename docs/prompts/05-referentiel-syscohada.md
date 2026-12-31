# Prompt 05 — Référentiel SYSCOHADA révisé et cycles A1 à A13

1. Tables de référentiel **globales** (non liées à un cabinet, lecture seule pour les cabinets) : `chart_accounts` (plan comptable SYSCOHADA révisé : numéro, intitulé, classe, sens normal), `audit_cycles` (A1–A13 issus de `data/referentiel/cycles.json`), `cycle_account_rules` (préfixes de comptes par cycle), `workpaper_templates` (trames, questionnaires, diligences types par cycle).
2. **Surcharges par cabinet** (avec `cabinet_id` et RLS) : règles de rattachement, trames personnalisées.
3. Seed du plan comptable SYSCOHADA révisé (source officielle à fournir ou à saisir ; vérifier les numéros et intitulés) et des cycles. Charger le **référentiel des cycles de `docs/PRD.md` annexe A** ; si le relevé du prototype (`data/referentiel/cycles.json`, module 00) existe, c'est lui qui est chargé.
4. Service `CycleMapper` (dans `packages/shared`) : rattachement par **préfixe le plus long**, tests unitaires sur les comptes de `data/balance_N.csv`.
5. Écran de consultation du référentiel et d'édition des surcharges (administrateur du cabinet).
