# Écarts et points à confirmer avec le prototype

Le prototype n'a pas encore été vu (NDA). Tout ce qui suit vient du CCTP et du PRD : **à comparer au module 00**.

| Sujet                    | Choix fait                                                                       | À vérifier                                          |
| ------------------------ | -------------------------------------------------------------------------------- | --------------------------------------------------- |
| Cycles A1 à A13          | Annexe A du PRD (`data/referentiel/cycles.json`)                                 | Intitulés, ordre, comptes rattachés                 |
| Trames et questionnaires | 13 trames rédigées par nos soins                                                 | À remplacer par celles du client                    |
| Plan comptable           | 181 comptes principaux, saisis sans la source officielle                         | À contrôler avec le plan SYSCOHADA révisé           |
| Rôles                    | Matrice de `packages/shared/src/permissions.ts`                                  | L'administrateur ne voit pas les dossiers (D18)     |
| Visas                    | Le premier visa fige la feuille (D19)                                            | Le cabinet préfère-t-il corriger sans réouverture ? |
| Questionnaire vide       | Une question sans réponse n'empêche pas de viser ; une diligence « À faire », si | Rendre les réponses obligatoires ?                  |
| Dernier visa             | L'EQCR vise avant l'associé                                                      | Ordre réel                                          |
| États de synthèse        | Anomalies, points ouverts, avancement, visas manquants                           | États supplémentaires                               |
| Navigation               | Onglets par mission, cycles à gauche                                             | Ergonomie du prototype                              |

Ces éléments sont des données ou des constantes isolées : les changer ne remet pas en cause l'architecture.
