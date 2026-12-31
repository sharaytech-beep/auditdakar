# Prompt 09 — Import de balances (Excel / CSV)

1. Import **.xlsx** et **.csv** (séparateurs `;` et `,`, encodages UTF-8 et Windows-1252) pour N et N-1, en **tâche BullMQ**.
2. **Assistant de correspondance** des colonnes (compte, intitulé, débit, crédit, ou solde signé), mémorisé par cabinet pour les imports suivants.
3. **Contrôles** : équilibre débit = crédit (au franc près), comptes inconnus du plan (proposition de rattachement), lignes en double, montants non numériques ; rapport d'import clair.
4. Rattachement automatique aux cycles (`CycleMapper`), écran de correction manuelle des rattachements.
5. Réimport : comparaison avec la version précédente, conservation de l'historique des versions de balance.
6. Fichiers de test : `data/balance_N.csv` et `data/balance_N-1.csv` (équilibrées, comptes SYSCOHADA). Ajouter des fichiers volontairement faux (déséquilibrée, colonnes inversées) pour les tests.
