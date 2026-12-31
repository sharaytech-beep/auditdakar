# Dossier technique et de sécurité (déclaration CDP)

Projet à faire relire et compléter par le client, responsable de la déclaration auprès de la **Commission de protection des données personnelles** (loi n° 2008-12). Les mentions **[à compléter]** dépendent de lui.

## 1. Responsable et finalités

- Responsable du traitement : **[à compléter]** (raison sociale, adresse, représentant). Chaque cabinet utilisateur est responsable des données de ses propres dossiers.
- Finalités : conduite et documentation des missions d'audit légal et contractuel, supervision, preuve des travaux (ISA 230), sécurité des accès.
- Fondement : obligations légales et professionnelles du commissaire aux comptes ; contrat pour les missions contractuelles. **[à valider par le conseil du client]**

## 2. Données et personnes

| Personnes                                   | Données                                                                       | Origine            |
| ------------------------------------------- | ----------------------------------------------------------------------------- | ------------------ |
| Collaborateurs des cabinets                 | Nom, e-mail professionnel, rôle, adresse IP, navigateur, actions journalisées | Cabinet, connexion |
| Dirigeants et contacts des entités auditées | Nom, fonction, coordonnées professionnelles                                   | Cabinet            |
| Personnes citées dans les pièces            | Contenu des pièces (contrats, états de paie, factures…)                       | Entité auditée     |

Aucune donnée sensible n'est demandée par l'application ; les pièces peuvent en contenir : les cabinets doivent limiter les pièces au nécessaire.

## 3. Destinataires et sous-traitants

- L'équipe de la mission et l'associé. L'administrateur du cabinet gère les comptes, sans accès aux dossiers. L'exploitant de la plateforme n'a pas d'accès par l'application.
- Hébergeur à Dakar : **[à compléter]**. Messagerie (SMTP) : **[à compléter]** ; les e-mails ne contiennent ni pièce ni donnée comptable. Stockage distant des sauvegardes : **[à compléter]**.
- **Transfert hors du Sénégal : aucun, si l'hébergeur, la messagerie et le stockage des sauvegardes sont au Sénégal.** Sinon, à déclarer. Le site n'appelle aucun service tiers (polices comprises).

## 4. Durées de conservation

| Données             | Durée                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------- |
| Dossiers de mission | Paramétrable par cabinet, 10 ans par défaut après clôture, puis purge confirmée par l'associé |
| Piste d'audit       | Conservée après la purge, comme preuve **[durée à fixer]**                                    |
| Sessions            | 24 heures au plus                                                                             |
| Sauvegardes         | 30 jours et 12 mois                                                                           |
| Journaux techniques | 26 semaines                                                                                   |

## 5. Mesures de sécurité

- **Cloisonnement** entre cabinets dans la base (Row Level Security), vérifié par des tests automatiques.
- **Accès** : comptes nominatifs, double authentification obligatoire, droits par rôle et par mission, verrouillage après 5 échecs.
- **Chiffrement** : HTTPS, pièces chiffrées au repos, sauvegardes AES-256, mots de passe hachés (argon2id).
- **Pièces** : antivirus, aucun accès public, liens de 15 minutes journalisés.
- **Traçabilité** : journal en ajout seul, chaîné par empreintes, vérifiable.
- **Serveur** : pare-feu, accès SSH par clé, blocage des attaques, mises à jour automatiques, surveillance.
- **Continuité** : sauvegarde quotidienne chiffrée et distante, restauration prévue par script, à essayer avant la déclaration.

Détail : `docs/architecture/ARCHITECTURE.md` et `docs/securite/ASVS.md`.

## 6. Droits des personnes

Demandes d'accès, de rectification, d'opposition et de suppression : **[contact à compléter]**. Le cabinet recherche la personne dans ses dossiers et rectifie ses données. La suppression peut être refusée pendant la durée légale de conservation des dossiers d'audit ; le refus est motivé par écrit.

## 7. Violation de données

1. Isoler (couper l'accès, garder les journaux) et noter l'heure de découverte.
2. Mesurer : cabinets, personnes et données touchés, à partir de la piste d'audit.
3. Prévenir les cabinets concernés, la CDP et, si le risque le justifie, les personnes. **[délais à valider par le conseil du client]**
4. Corriger, changer les secrets, restaurer si nécessaire.
5. Rédiger un compte rendu et l'ajouter au registre des incidents.
