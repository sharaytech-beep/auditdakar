import { describe, expect, it } from 'vitest';
import { findTopic, TOPICS } from './help';

describe('assistant de la page d’accueil', () => {
  it.each([
    ['c’est combien le prix ?', 'Combien ça coûte ?'],
    ['Mes données sont en sécurité ?', 'Nos dossiers sont-ils protégés ?'],
    ['je n’ai pas reçu le code par mail', 'Je ne reçois pas mon code'],
    ['MOT DE PASSE OUBLIÉ', "J'ai oublié mon mot de passe"],
    ['vous êtes hébergés où', 'Où sont hébergées les données ?'],
    ['je voudrais inscrire mon cabinet', 'Comment inscrire mon cabinet ?'],
    ['je veux tester', 'Puis-je essayer avant ?'],
    ['importer un fichier excel', 'Quels fichiers de balance importer ?'],
    ['qui signe le dernier visa', 'Comment marchent les visas ?'],
  ])('%s', (asked, expected) => expect(findTopic(asked)?.question).toBe(expected));
  it('ne répond pas au hasard', () => {
    expect(findTopic('quel temps fait-il demain')?.question).toBeUndefined();
    expect(findTopic('')).toBeUndefined();
  });
  it('se retrouve par sa propre question', () => {
    for (const t of TOPICS) expect(findTopic(t.question)).toBe(t);
  });
});
