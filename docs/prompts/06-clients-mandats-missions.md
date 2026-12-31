# Prompt 06 — Clients audités, mandats et missions

1. **Entités auditées** : raison sociale, forme juridique, RCCM, NINEA (ou identifiant fiscal du pays), secteur, adresse, dirigeants, contacts, groupe éventuel.
2. **Mandats** : type (audit **légal** / **contractuel**), date et organe de nomination, durée, exercices couverts, co-commissaire éventuel.
3. **Missions** (une par exercice) : dates d'exercice, calendrier (planification, intérim, final, rapport), **équipe** avec rôle par mission (`mission_members`), réviseur indépendant si requis, **seuils** (signification, planification, anomalies insignifiantes) en FCFA.
4. Création de la mission → génération de l'arborescence **dossier permanent + dossier annuel (cycles A1–A13)** depuis les trames du référentiel.
5. Écrans : liste des missions (filtres : client, exercice, statut, associé), fiche mission avec navigation latérale par dossier et par cycle.
