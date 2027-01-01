// API des tests navigateur : base jetable « audit_e2e_test », référentiel et cabinet fictif neufs à chaque lancement.
import { execFileSync, spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const api = path.join(root, 'apps/api');
const require = createRequire(path.join(api, 'package.json'));
const { PrismaClient } = require('@prisma/client');
const NAME = 'audit_e2e_test';
const at = (url, name) => Object.assign(new URL(url), { pathname: `/${name}` }).toString();
const migrator =
  process.env.TEST_DATABASE_MIGRATOR_URL ??
  'postgresql://app_migrator:app_migrator@127.0.0.1:5433/audit_test';
const user =
  process.env.TEST_DATABASE_URL ?? 'postgresql://app_user:app_user@127.0.0.1:5433/audit_test';

const admin = new PrismaClient({ datasourceUrl: migrator });
await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${NAME} WITH (FORCE)`);
await admin.$executeRawUnsafe(`CREATE DATABASE ${NAME}`);
await admin.$disconnect();

const env = {
  ...process.env,
  NODE_ENV: 'development',
  PORT: '4000',
  WEB_URL: 'http://localhost:3100',
  DATABASE_URL: at(user, NAME),
  DATABASE_MIGRATOR_URL: at(migrator, NAME),
  APP_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString('base64'),
  LOCAL_STORAGE_DIR: path.join(root, '.local/e2e-files'),
  // Vides : jamais les services réels que le fichier .env du poste pourrait désigner.
  ...Object.fromEntries(
    ['REDIS_URL', 'S3_ENDPOINT', 'CLAMAV_HOST', 'SMTP_HOST'].map((k) => [k, '']),
  ),
};
const run = (args, options = {}) =>
  execFileSync(process.execPath, args, { cwd: api, env, ...options });
run([require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], {
  env: { ...env, DATABASE_URL: env.DATABASE_MIGRATOR_URL },
  stdio: 'pipe',
});
run(['dist/cli/main.js', 'referentiel']);
const demo = run(['dist/cli/main.js', 'demo']).toString();
const operator = run(['dist/cli/main.js', 'super-admin', 'plateforme@demo.test']).toString();
mkdirSync(path.join(root, '.local/e2e'), { recursive: true });
writeFileSync(
  path.join(root, '.local/e2e/acces.json'),
  JSON.stringify({
    demo: /: (\S+)\s*$/.exec(demo)[1],
    operator: /fois\) : (\S+)/.exec(operator)[1],
  }),
);
const child = spawn(process.execPath, ['dist/main.js'], {
  cwd: api,
  env,
  stdio: ['ignore', 'pipe', 'inherit'],
});
// Sans serveur d'e-mail, l'API écrit ses messages dans son journal : les tests y lisent le lien d'inscription.
child.stdout.pipe(createWriteStream(path.join(root, '.local/e2e/api.log')));
child.stdout.pipe(process.stdout);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => child.kill());
child.on('exit', (code) => process.exit(code ?? 0));
