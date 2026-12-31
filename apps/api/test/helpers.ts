import 'reflect-metadata';
import type { GlobalRole } from '@audit/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { hashPassword } from '../src/auth/passwords';
import { configureApp } from '../src/bootstrap';
import { requestContext } from '../src/core/context';
import { randomToken, sha256 } from '../src/core/crypto';
import { Db } from '../src/core/db';
import { Jobs } from '../src/core/jobs';

export const PASSWORD = 'Baobab-Lagune-7391';
export interface Person {
  id: string;
  email: string;
  cookie: string;
}
export type Client = ReturnType<typeof client>;

export function client(app: NestExpressApplication, person?: { cookie: string }) {
  const send = (
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    url: string,
    body?: object,
  ) => {
    const r = request(app.getHttpServer())
      [method](`/api/v1${url}`)
      .set('x-requested-with', 'audit');
    if (person) void r.set('Cookie', person.cookie);
    return body ? r.send(body) : r;
  };
  return {
    get: (u: string) => send('get', u),
    post: (u: string, b?: object) => send('post', u, b),
    put: (u: string, b?: object) => send('put', u, b),
    patch: (u: string, b?: object) => send('patch', u, b),
    delete: (u: string, b?: object) => send('delete', u, b),
  };
}

export async function createApp() {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = configureApp(
    module.createNestApplication<NestExpressApplication>({ logger: ['error'] }),
  ) as NestExpressApplication;
  // Un seul serveur pour toute la suite, au lieu d'un serveur éphémère par requête.
  await app.listen(0, '127.0.0.1');
  return { app, db: app.get(Db), jobs: app.get(Jobs) };
}

/** Exécute du SQL avec le compte de l'APPLICATION, dans le contexte d'un cabinet. */
export const raw = new PrismaClient();
export const asCabinet = <T>(
  cabinetId: string,
  fn: (tx: Parameters<Parameters<typeof raw.$transaction>[0]>[0]) => Promise<T>,
) =>
  raw.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.cabinet_id', ${cabinetId}, true)`;
    return fn(tx as never);
  });
export const owner = () => new PrismaClient({ datasourceUrl: process.env.DATABASE_MIGRATOR_URL });

/** Cabinet complet avec un utilisateur par rôle, déjà connecté. */
export async function createCabinet(db: Db, name: string) {
  const cabinetId = randomUUID();
  const passwordHash = await hashPassword(PASSWORD);
  const slug = `${name.toLowerCase().replace(/\W/g, '')}-${cabinetId.slice(0, 8)}`;
  await asCabinet(cabinetId, (tx) => tx.cabinet.create({ data: { id: cabinetId, name } }));
  const roles: Record<string, GlobalRole> = {
    admin: 'ADMIN_CABINET',
    partner: 'ASSOCIE',
    manager: 'CHEF_MISSION',
    junior: 'AUDITEUR',
    eqcr: 'REVISEUR_INDEPENDANT',
    outsider: 'AUDITEUR',
  };
  const people = {} as Record<
    'admin' | 'partner' | 'manager' | 'junior' | 'eqcr' | 'outsider',
    Person
  >;
  for (const [key, role] of Object.entries(roles)) {
    const token = randomToken();
    const email = `${key}@${slug}.test`;
    const id = await requestContext.run({ ip: '', agent: 'test' }, () =>
      db.auth(
        async (tx) => {
          const u = await tx.user.create({
            data: { email, fullName: `${key} ${name}`, passwordHash, emailCodeEnabled: true },
          });
          await tx.cabinetMember.create({ data: { cabinetId, userId: u.id, role } });
          await tx.session.create({
            data: {
              tokenHash: sha256(token),
              userId: u.id,
              cabinetId,
              step: 'FULL',
              expiresAt: new Date(Date.now() + 3600_000),
            },
          });
          return u.id;
        },
        { cabinetId },
      ),
    );
    people[key as keyof typeof people] = { id, email, cookie: `audit_session=${token}` };
  }
  return { cabinetId, ...people };
}

export async function createMission(
  app: NestExpressApplication,
  c: Awaited<ReturnType<typeof createCabinet>>,
  extra: object = {},
) {
  const partner = client(app, c.partner);
  const entity = (await partner.post('/entities', { name: 'Client Test SA' }).expect(201)).body;
  const mandate = (
    await partner
      .post(`/entities/${entity.id}/mandates`, {
        type: 'LEGAL',
        appointedOn: '2024-05-01',
        firstYear: 2024,
        lastYear: 2029,
      })
      .expect(201)
  ).body;
  const settings = {
    startsOn: '2026-01-01',
    endsOn: '2026-12-31',
    materiality: '5000000',
    planningMateriality: '3500000',
    trivialThreshold: '250000',
    variationPercent: 10,
    visaLevels: 3,
    eqcrRequired: false,
    ...extra,
  };
  const mission = (
    await partner
      .post('/missions', { mandateId: mandate.id, fiscalYear: 2026, ...settings })
      .expect(201)
  ).body;
  await partner
    .put(`/missions/${mission.id}/members`, { userId: c.manager.id, role: 'CHEF_MISSION' })
    .expect(204);
  await partner
    .put(`/missions/${mission.id}/members`, { userId: c.junior.id, role: 'AUDITEUR' })
    .expect(204);
  return {
    entityId: entity.id as string,
    mandateId: mandate.id as string,
    missionId: mission.id as string,
    settings,
  };
}
