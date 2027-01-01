import { config as loadEnv } from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

if (process.env.NODE_ENV !== 'test')
  loadEnv({
    path: [path.resolve(process.cwd(), '.env'), path.resolve(process.cwd(), '../../.env')],
    quiet: true,
  });

const blank = (v: unknown) => (v === '' ? undefined : v);
const optional = z.preprocess(blank, z.string().optional());
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),
  WEB_URL: z.string().default('http://localhost:3000'),
  /** 32 octets en base64 : chiffre les secrets TOTP et les fichiers du mode local, signe les liens locaux. */
  APP_ENCRYPTION_KEY: z
    .string()
    .refine((k) => Buffer.from(k, 'base64').length === 32, '32 octets en base64 attendus'),
  TOTP_ISSUER: z.string().default('Plateforme Audit'),
  REDIS_URL: optional,
  S3_ENDPOINT: optional,
  /** Adresse de MinIO vue par le navigateur, si elle diffère de S3_ENDPOINT. */
  S3_PUBLIC_ENDPOINT: optional,
  S3_BUCKET: z.string().default('audit-documents'),
  S3_REGION: z.string().default('us-east-1'),
  S3_ACCESS_KEY_ID: optional,
  S3_SECRET_ACCESS_KEY: optional,
  S3_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(30).max(900).default(900),
  LOCAL_STORAGE_DIR: z.string().default(path.resolve(process.cwd(), '../../.local/files')),
  CLAMAV_HOST: optional,
  CLAMAV_PORT: z.coerce.number().default(3310),
  SMTP_HOST: optional,
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_USER: optional,
  SMTP_PASSWORD: optional,
  EMAIL_FROM: z.string().default('Plateforme Audit <no-reply@example.com>'),
  PDF_CHROMIUM_PATH: optional,
  /** Démonstration publique : on y entre en choisissant un profil fictif, sans mot de passe. Jamais sur la vraie base. */
  DEMO_MODE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  /** Inscription libre des cabinets. À fermer pour une installation dans les locaux d'un seul cabinet. */
  SIGNUP_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  /** Avertissement affiché à l'inscription, par exemple tant que le serveur de Dakar n'est pas prêt. */
  SIGNUP_NOTICE: optional,
  /** Adresse de la démonstration, proposée par la vraie application. */
  DEMO_URL: z.preprocess(blank, z.url({ protocol: /^https?$/ }).optional()),
});

export type Config = z.infer<typeof schema>;

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success)
    throw new Error(
      `Configuration invalide :\n${parsed.error.issues.map((i) => `- ${i.path.join('.')} : ${i.message}`).join('\n')}`,
    );
  const c = parsed.data;
  // La démonstration s'ouvre sans mot de passe : elle refuse de démarrer si elle est reliée aux vrais services.
  if (c.DEMO_MODE) {
    const real = (['REDIS_URL', 'S3_ENDPOINT', 'SMTP_HOST'] as const).filter((k) => c[k]);
    if (real.length)
      throw new Error(`DEMO_MODE est incompatible avec les vrais services : ${real.join(', ')}`);
    if (c.NODE_ENV === 'production' && !c.CLAMAV_HOST)
      throw new Error('Obligatoire en production : CLAMAV_HOST');
    return c;
  }
  if (c.NODE_ENV === 'production') {
    const missing = (
      [
        'REDIS_URL',
        'S3_ENDPOINT',
        'S3_ACCESS_KEY_ID',
        'S3_SECRET_ACCESS_KEY',
        'CLAMAV_HOST',
        'SMTP_HOST',
      ] as const
    ).filter((k) => !c[k]);
    if (missing.length) throw new Error(`Obligatoire en production : ${missing.join(', ')}`);
  }
  return c;
}

let cached: Config | undefined;
export const config = (): Config => (cached ??= readConfig());
