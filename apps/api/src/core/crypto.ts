import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { config } from './config';

const key = () => Buffer.from(config().APP_ENCRYPTION_KEY, 'base64');

export const sha256 = (v: string | Buffer) => createHash('sha256').update(v).digest('hex');
export const randomToken = () => randomBytes(32).toString('base64url');
/** Empreinte à clé pour les codes courts : une fuite de la base ne permet pas de les retrouver. */
export const keyedHash = (v: string) => createHmac('sha256', key()).update(v).digest('hex');
export const safeEqual = (a: string, b: string) => {
  const [x, y] = [Buffer.from(sha256(a)), Buffer.from(sha256(b))];
  return timingSafeEqual(x, y);
};

/** AES-256-GCM : iv (12) | étiquette (16) | données. */
export function encrypt(data: Buffer): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}
export function decrypt(data: Buffer): Buffer {
  const d = createDecipheriv('aes-256-gcm', key(), data.subarray(0, 12), { authTagLength: 16 });
  d.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([d.update(data.subarray(28)), d.final()]);
}

/** Jeton signé à durée limitée (liens du stockage local). */
export function signToken(payload: object, ttlSeconds: number): string {
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + ttlSeconds * 1000 }),
  ).toString('base64url');
  return `${body}.${keyedHash(body)}`;
}
export function readToken<T>(token: string): (T & { exp: number }) | null {
  const [body, signature] = token.split('.');
  if (!body || !signature || !safeEqual(signature, keyedHash(body))) return null;
  const data = JSON.parse(Buffer.from(body, 'base64url').toString()) as T & { exp: number };
  return data.exp > Date.now() ? data : null;
}

// --- TOTP (RFC 6238 : SHA-1, 6 chiffres, 30 s), compatible Google et Microsoft Authenticator.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(data: Buffer): string {
  let bits = '';
  for (const b of data) bits += b.toString(2).padStart(8, '0');
  return (bits.match(/.{1,5}/g) ?? []).map((x) => ALPHABET[parseInt(x.padEnd(5, '0'), 2)]).join('');
}
export function totpCode(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', secret).update(counter).digest();
  const offset = h[19]! & 15;
  return String((h.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
export const currentStep = (now = Date.now()) => Math.floor(now / 30_000);
/** Renvoie le pas accepté (±30 s) s'il est postérieur au dernier utilisé : un code ne sert qu'une fois. */
export function verifyTotp(
  secret: Buffer,
  code: string,
  lastStep: number,
  now = Date.now(),
): number | null {
  for (const step of [currentStep(now), currentStep(now) - 1, currentStep(now) + 1])
    if (step > lastStep && safeEqual(totpCode(secret, step), code)) return step;
  return null;
}
