// Base de test neuve à chaque lancement : schéma public recréé, migrations, référentiel.
import { PrismaClient } from '@prisma/client';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { loadReference } from '../src/cli/reference';

export default async function setup() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('./env.js');
  const url = process.env.DATABASE_MIGRATOR_URL!;
  if (!new URL(url).pathname.endsWith('_test'))
    throw new Error('La base de test doit se terminer par _test');
  const db = new PrismaClient({ datasourceUrl: url });
  await db.$executeRawUnsafe('DROP SCHEMA public CASCADE');
  await db.$executeRawUnsafe('CREATE SCHEMA public');
  // Base jetable : inutile d'attendre le disque à chaque validation.
  await db.$executeRawUnsafe(
    `ALTER DATABASE "${new URL(url).pathname.slice(1)}" SET synchronous_commit = off`,
  );
  await db.$disconnect();
  execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
  await loadReference(url);
}
