import { hash, verify } from '@node-rs/argon2';

/** Racines de mots de passe divulgués les plus courants (liste hors ligne, à compléter : voir docs/modules/03). */
const COMMON = [
  'password',
  'motdepasse',
  'azerty',
  'qwerty',
  '123456',
  '654321',
  'abcdef',
  'iloveyou',
  'jetaime',
  'bienvenue',
  'welcome',
  'admin',
  'letmein',
  'soleil',
  'football',
  'dakar',
  'senegal',
  'changeme',
  'secret',
  'passer',
  'audit',
  'cabinet',
  'monkey',
  'dragon',
  'master',
];
/** Refuse un mot de passe trop prévisible, même long ; renvoie le motif ou null. */
export function weakness(password: string, identity: string[]): string | null {
  const plain = password
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/0/g, 'o')
    .replace(/@/g, 'a')
    .replace(/[$]/g, 's');
  if (new Set(plain).size < 6) return 'Mot de passe trop répétitif';
  let rest = plain;
  for (const word of [
    ...COMMON.map((w) => w.replace(/0/g, 'o')),
    ...identity.map((x) => x.toLowerCase()).filter((x) => x.length >= 4),
  ])
    rest = rest.split(word).join('');
  if (rest.replace(/[^a-z]/g, '').length < 5 && rest !== plain)
    return 'Mot de passe trop courant : évitez les mots usuels et votre nom';
  return null;
}
// Argon2id, paramètres OWASP (19 Mio, 2 passes).
const options = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };
export const hashPassword = (p: string) => hash(p, options);
let dummy: Promise<string> | undefined;
/** Même durée que le compte existe ou non. */
export async function checkPassword(
  stored: string | undefined,
  password: string,
): Promise<boolean> {
  dummy ??= hashPassword('compte-inexistant');
  const ok = await verify(stored ?? (await dummy), password).catch(() => false);
  return ok && stored !== undefined;
}
