#!/usr/bin/env node
// PostgreSQL de développement pour un PC SANS Docker : instance séparée dans .local/pg, port 5433.
// Ne touche jamais au PostgreSQL déjà installé (port 5432) : seuls ses programmes sont réutilisés.
// Usage : node scripts/local-db.mjs start | stop | status
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readdirSync } from 'node:fs';
import path from 'node:path';

const action = process.argv[2] ?? 'start';
const root = path.resolve(import.meta.dirname, '..');
const data = path.join(root, '.local', 'pg');
const port = process.env.LOCAL_PG_PORT ?? '5433';
const exe = process.platform === 'win32' ? '.exe' : '';

function binDir() {
  if (process.env.PG_BIN) return process.env.PG_BIN;
  const base = 'C:/Program Files/PostgreSQL';
  if (process.platform !== 'win32' || !existsSync(base)) return '';
  const versions = readdirSync(base).filter((v) => Number(v) >= 16);
  if (!versions.length) throw new Error('PostgreSQL 16 ou plus récent est introuvable.');
  return path.join(base, versions.sort((a, b) => Number(b) - Number(a))[0], 'bin');
}
const bin = (name) => path.join(binDir(), name + exe);
const run = (name, args, opts = {}) => execFileSync(bin(name), args, { stdio: 'inherit', ...opts });
const running = () => {
  try {
    execFileSync(bin('pg_ctl'), ['-D', data, 'status'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

if (action === 'status') {
  console.log(running() ? `démarré (port ${port})` : 'arrêté');
} else if (action === 'stop') {
  if (running()) run('pg_ctl', ['-D', data, '-m', 'fast', 'stop']);
} else {
  const fresh = !existsSync(path.join(data, 'PG_VERSION'));
  if (fresh) {
    mkdirSync(path.dirname(data), { recursive: true });
    run('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--no-locale'], {
      stdio: 'ignore',
    });
  }
  if (!running()) {
    const log = openSync(path.join(root, '.local', 'pg.log'), 'a');
    spawn(
      bin('pg_ctl'),
      ['-D', data, '-w', '-o', `-p ${port} -c listen_addresses=127.0.0.1`, 'start'],
      {
        detached: true,
        stdio: ['ignore', log, log],
        windowsHide: true,
      },
    ).unref();
    for (let i = 0; i < 40 && !running(); i++) await new Promise((r) => setTimeout(r, 250));
    await new Promise((r) => setTimeout(r, 1000));
  }
  if (fresh) {
    const init = path.join(root, 'infra', 'postgres', 'init', '01-roles.sql');
    run('psql', [
      '-h',
      '127.0.0.1',
      '-p',
      port,
      '-U',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
      '-q',
      '-f',
      init,
    ]);
  }
  console.log(`PostgreSQL de développement prêt sur 127.0.0.1:${port}`);
}
