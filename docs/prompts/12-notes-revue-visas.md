# Prompt 12 — Notes de revue et circuit de visas

1. **Notes de revue** sur une feuille ou un élément : auteur, destinataire, texte, statut **Ouvert → Répondu → Clôturé**, fil de réponses, relance, filtre « mes notes ouvertes ».
2. **Visas** : circuit configurable par mission (double : Auditeur → Chef de mission ; triple : + Associé ; + EQCR si requis), apposition par l'utilisateur habilité, horodatage, empreinte du contenu visé.
3. **Verrouillage** de la feuille après le dernier visa ; modification impossible côté API et base (trigger qui refuse l'`UPDATE` si verrouillée).
4. **Réouverture** : rôle habilité, motif obligatoire, visas suivants annulés, trace complète.
5. Blocage du visa final si des notes de revue sont encore ouvertes sur la feuille.
6. Tableau de suivi des visas par cycle et par mission.
