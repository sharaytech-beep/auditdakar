/** Numéro WhatsApp de Digital Identity, celui publié sur son site. Une seule ligne à changer. */
export const WHATSAPP = '221772153333';
export const whatsappLink = (text: string) =>
  `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;

export interface Topic {
  question: string;
  answer: string;
  /** Mots des visiteurs, sans accents. */
  words: string;
  link?: { href: string; label: string };
  demo?: boolean;
}
/** Uniquement ce que l'application fait vraiment : l'assistant n'invente rien. */
export const TOPICS: Topic[] = [
  {
    question: 'Que fait la plateforme ?',
    answer:
      "Elle réunit toute la mission d'audit au même endroit : mandat, balances, feuilles de travail par cycle, pièces, notes de revue, visas, synthèse et clôture, selon le SYSCOHADA révisé.",
    words: 'sert servir fonctionnalite plateforme logiciel application syscohada ohada audit',
    link: { href: '#parcours', label: 'Voir la balance' },
  },
  {
    question: 'Puis-je essayer avant ?',
    answer:
      'Oui. La démonstration contient un cabinet fictif : choisissez un profil et entrez en un clic, sans mot de passe.',
    words: 'essayer essai demo demonstration tester test voir gratuit profil',
    demo: true,
  },
  {
    question: 'Comment inscrire mon cabinet ?',
    answer:
      "Indiquez la raison sociale, le numéro à l'Ordre et votre e-mail. Ouvrez le lien reçu, puis complétez le dossier du cabinet. Nous l'analysons et vous prévenons par e-mail dès l'activation. L'essai de 30 jours commence à ce moment-là.",
    words: 'inscrire inscription nouveau creer ouvrir rejoindre commencer enregistrer cabinet',
    link: { href: '/inscription', label: 'Inscrire mon cabinet' },
  },
  {
    question: 'Nos dossiers sont-ils protégés ?',
    answer:
      "Oui. Chaque cabinet est séparé des autres dans la base de données, les pièces sont chiffrées, et chaque opération sensible reste dans une piste d'audit qui ne s'efface pas.",
    words:
      'securite securise protege protection confidentiel confidentialite secret donnees piece chiffre pirate vol',
    link: { href: '#securite', label: 'Voir la confidentialité' },
  },
  {
    question: 'Comment marchent les visas ?',
    answer:
      "Auditeur, chef de mission, puis associé signent dans cet ordre. Le dernier visa verrouille la feuille. La rouvrir demande une personne habilitée et un motif, qui reste dans la piste d'audit.",
    words: 'visa viser signer signature valider validation verrouiller rouvrir revue circuit',
    link: { href: '#visa', label: 'Voir les visas' },
  },
  {
    question: 'Quels fichiers de balance importer ?',
    answer:
      "Des balances générales Excel ou CSV, pour l'exercice et le précédent. Les colonnes sont reconnues et l'équilibre débit et crédit est contrôlé avant l'import.",
    words: 'balance importer import excel csv fichier sage compte colonne',
    link: { href: '#parcours', label: 'Voir la balance' },
  },
  {
    question: 'Où sont hébergées les données ?',
    answer:
      'La plateforme est conçue pour être hébergée à Dakar, ou installée dans les locaux de votre cabinet.',
    words: 'heberge hebergement hebergee serveur dakar senegal local locaux site installer cloud',
  },
  {
    question: 'Je ne reçois pas mon code',
    answer:
      "Regardez d'abord dans les courriers indésirables, puis demandez un nouveau code depuis la page de connexion. Si rien n'arrive, l'administrateur de votre cabinet peut vérifier votre adresse.",
    words: 'code recois recevoir recu mail email courrier connexion connecter entrer',
    link: { href: '/connexion', label: 'Aller à la connexion' },
  },
  {
    question: "J'ai oublié mon mot de passe",
    answer:
      "L'administrateur de votre cabinet peut vous redonner un accès depuis la page des utilisateurs.",
    words: 'mot passe oublie perdu password reinitialiser bloque acces compte',
  },
  {
    question: 'Combien ça coûte ?',
    answer:
      "Trois formules, selon la taille de votre équipe et le nombre de missions. L'essai de 30 jours est gratuit.",
    words:
      'prix tarif cout coute couter combien payer abonnement licence devis cher formule gratuit',
    link: { href: '#tarifs', label: 'Voir les tarifs' },
  },
];

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2)
    .map((w) => w.replace(/s$/, ''));
/** Mot commun, ou même début pour les mots assez longs (« hébergé », « hébergement »). */
const same = (a: string, b: string) =>
  a === b || (Math.min(a.length, b.length) >= 5 && a.slice(0, 5) === b.slice(0, 5));
const EMPTY = new Set(
  plain(
    'fait marchent quel les des une est que qui dans pour avec mon mes nos vos votre notre puis comment quels ont sont peut etre avez',
  ),
);

export function findTopic(question: string): Topic | undefined {
  const asked = plain(question).filter((w) => !EMPTY.has(w));
  let best: { topic: Topic; score: number } | undefined;
  for (const topic of TOPICS) {
    const words = plain(`${topic.question} ${topic.words}`).filter((w) => !EMPTY.has(w));
    const score = asked.filter((a) => words.some((w) => same(a, w))).length;
    if (score > (best?.score ?? 0)) best = { topic, score };
  }
  return best?.topic;
}
