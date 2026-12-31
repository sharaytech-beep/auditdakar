// Charge ou met à jour le référentiel global avec le compte propriétaire (l'application n'y a accès qu'en lecture).
// Rejouable sans risque : les trames déjà utilisées dans les missions n'en dépendent plus.
import { expandPrefixes } from '@audit/shared';
import { PrismaClient } from '@prisma/client';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const dir = () => {
  const found = [
    process.env.REFERENTIEL_DIR,
    path.resolve(process.cwd(), 'data/referentiel'),
    path.resolve(process.cwd(), '../../data/referentiel'),
  ].find((d) => d && existsSync(d));
  if (!found) throw new Error('Dossier data/referentiel introuvable');
  return found;
};
const read = <T>(name: string) => JSON.parse(readFileSync(path.join(dir(), name), 'utf8')) as T;

export async function loadReference(url: string) {
  const db = new PrismaClient({ datasourceUrl: url });
  try {
    const cycles = read<{ code: string; label: string; prefixes: string[] }[]>('cycles.json');
    const accounts =
      read<{ number: string; label: string; normalSide: string }[]>('plan-comptable.json');
    const templates = read<
      {
        cycleCode: string;
        title: string;
        objectives: string;
        procedures: string[];
        questions: object[];
      }[]
    >('trames.json');
    await db.$transaction([
      db.workpaperTemplate.deleteMany(),
      db.cycleAccountRule.deleteMany(),
      db.auditCycle.deleteMany(),
      db.chartAccount.deleteMany(),
      db.auditCycle.createMany({
        data: cycles.map(({ code, label }, position) => ({ code, label, position })),
      }),
      db.cycleAccountRule.createMany({
        data: cycles
          .flatMap((c) => expandPrefixes(c.code, c.prefixes))
          .map(({ prefix, cycleCode }) => ({ prefix, cycleCode })),
      }),
      db.chartAccount.createMany({
        data: accounts.map((a) => ({ ...a, accountClass: Number(a.number[0]) })),
      }),
      db.workpaperTemplate.createMany({
        data: templates.map((t, position) => ({ ...t, position })),
      }),
    ]);
    return { cycles: cycles.length, accounts: accounts.length, templates: templates.length };
  } finally {
    await db.$disconnect();
  }
}
