// Applique les migrations avec le compte propriétaire (app_migrator), jamais avec celui de l'application.
import { config } from 'dotenv';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const here = path.resolve(import.meta.dirname, '..');
config({ path: [path.join(here, '.env'), path.join(here, '../../.env')], quiet: true });
const url = process.env.DATABASE_MIGRATOR_URL;
if (!url) throw new Error('DATABASE_MIGRATOR_URL est absent');
const prisma = createRequire(import.meta.url).resolve('prisma/build/index.js');
execFileSync(
  process.execPath,
  [prisma, 'migrate', 'deploy', '--schema', path.join(here, 'prisma/schema.prisma')],
  {
    stdio: 'inherit',
    cwd: here,
    env: { ...process.env, DATABASE_URL: url },
  },
);
