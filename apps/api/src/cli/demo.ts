import type { INestApplicationContext } from '@nestjs/common';
import type { GlobalRole } from '@audit/shared';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { DEMO_CABINET_ID, DEMO_PEOPLE, demoEmail } from '../auth/demo';
import { hashPassword } from '../auth/passwords';
import { BalancesService } from '../balances/balances';
import { requestContext } from '../core/context';
import { randomToken } from '../core/crypto';
import { Db } from '../core/db';
import { Jobs } from '../core/jobs';
import { MissionsService } from '../missions/missions';

/** Cabinet de démonstration, entièrement fictif. Refuse de s'exécuter une seconde fois. */
export async function seedDemo(app: INestApplicationContext): Promise<string> {
  const db = app.get(Db);
  const password = `${randomToken().slice(0, 14)}-Aa7`;
  const passwordHash = await hashPassword(password);
  const people = DEMO_PEOPLE.map((p) => [p.key, p.fullName, p.role] as const);
  const cabinetId = DEMO_CABINET_ID;
  const as = <T>(userId: string, role: GlobalRole, fn: () => Promise<T>) =>
    requestContext.run(
      {
        ip: 'serveur',
        agent: 'démonstration',
        actor: { userId, cabinetId, role, isPlatformAdmin: false },
      },
      fn,
    );
  const ids: Record<string, string> = Object.fromEntries(people.map(([k]) => [k, randomUUID()]));
  await db.auth(async (tx) => {
    if (await tx.user.findUnique({ where: { email: demoEmail('associe') } }))
      throw new Error('La démonstration existe déjà.');
    for (const [k, fullName] of people)
      await tx.user.create({
        data: { id: ids[k], email: demoEmail(k), fullName, passwordHash },
      });
  });
  await as(ids.admin!, 'ADMIN_CABINET', () =>
    db.tenant((tx) =>
      tx.cabinet.create({
        data: {
          id: cabinetId,
          name: 'Cabinet Démonstration',
          orderNumber: 'DEMO-001',
          address: 'Dakar',
        },
      }),
    ),
  );
  await db.auth(
    async (tx) => {
      for (const [k, , role] of people)
        await tx.cabinetMember.create({ data: { cabinetId, userId: ids[k]!, role } });
    },
    { cabinetId, userId: ids.admin! },
  );
  await as(ids.associe!, 'ASSOCIE', async () => {
    const missions = app.get(MissionsService);
    const entity = await missions.createEntity({
      name: 'Teranga Négoce SA (fictif)',
      legalForm: 'SA',
      sector: 'Négoce',
      address: 'Dakar',
      managers: 'Direction fictive',
    });
    const mandate = await missions.createMandate(entity.id, {
      type: 'LEGAL',
      appointedOn: '2025-05-15',
      appointedBy: 'Assemblée générale ordinaire',
      firstYear: 2025,
      lastYear: 2030,
    });
    const mission = await missions.create({
      mandateId: mandate.id,
      fiscalYear: 2026,
      startsOn: '2026-01-01',
      endsOn: '2026-12-31',
      planningOn: '2026-10-15',
      interimOn: '2026-11-20',
      finalOn: '2027-03-01',
      reportOn: '2027-04-30',
      materiality: '5000000',
      planningMateriality: '3500000',
      trivialThreshold: '250000',
      variationPercent: 10,
      visaLevels: 3,
      eqcrRequired: false,
    });
    await missions.setMember(mission.id, { userId: ids.chef!, role: 'CHEF_MISSION' });
    await missions.setMember(mission.id, { userId: ids.auditeur!, role: 'AUDITEUR' });
    const balances = app.get(BalancesService);
    for (const [period, file] of [
      ['N', 'balance_N.csv'],
      ['N1', 'balance_N-1.csv'],
    ] as const) {
      const buffer = readFileSync(
        path.resolve(process.cwd(), existsSync('data') ? 'data' : '../../data', file),
      );
      const p = await balances.preview(mission.id, { buffer, originalname: file });
      await balances.start(mission.id, period, p.fileKey, file, p.mapping!);
      await app.get(Jobs).idle();
    }
  });
  return `Cabinet de démonstration créé. Comptes : ${people.map(([k]) => demoEmail(k)).join(', ')}\nMot de passe commun (affiché une seule fois) : ${password}`;
}

/** Vraie application : suspend le cabinet fictif et ferme ses comptes. Rien n'est effacé, la piste d'audit reste entière. */
export async function retireDemo(app: INestApplicationContext): Promise<string> {
  const db = app.get(Db);
  const users = await db.auth((tx) =>
    tx.user.findMany({
      where: { email: { in: DEMO_PEOPLE.map((p) => demoEmail(p.key)) }, active: true },
      include: { members: true },
    }),
  );
  if (!users.length) return 'Aucun compte fictif actif : rien à retirer.';
  const ids = users.map((u) => u.id);
  for (const cabinetId of new Set(users.flatMap((u) => u.members.map((m) => m.cabinetId)))) {
    const real = await db.auth((tx) =>
      tx.cabinetMember.count({ where: { cabinetId, userId: { notIn: ids }, active: true } }),
    );
    if (real) continue; // de vrais collaborateurs y travaillent
    await requestContext.run(
      {
        ip: 'serveur',
        agent: 'ligne de commande',
        actor: { userId: ids[0]!, cabinetId, role: 'ADMIN_CABINET', isPlatformAdmin: false },
      },
      () =>
        db.tenant((tx) =>
          tx.cabinet.update({ where: { id: cabinetId }, data: { suspended: true } }),
        ),
    );
  }
  await db.auth(async (tx) => {
    await tx.session.deleteMany({ where: { userId: { in: ids } } });
    await tx.user.updateMany({ where: { id: { in: ids } }, data: { active: false } });
  });
  return `${ids.length} comptes fictifs fermés, cabinet de démonstration suspendu.`;
}
