---
description: Fait le point et met à jour PROJECT_STATUS.md
---

1. Lis `PROJECT_STATUS.md` et `git log --oneline -20`.
2. Lance `pnpm lint`, `pnpm typecheck` et `pnpm test`.
3. Vérifie qu'aucune table métier n'est sans politique RLS (requête sur `pg_policies`) et que la piste d'audit refuse `UPDATE`/`DELETE`.
4. Mets à jour le statut des modules, les bugs et les prochaines tâches.
5. Résumé en 5 lignes maximum et prochain prompt à lancer.
