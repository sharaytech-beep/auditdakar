import type { NestExpressApplication } from '@nestjs/platform-express';
import { DEMO_CABINET_ID, demoEmail } from '../src/auth/demo';
import { retireDemo } from '../src/cli/demo';
import { prepareDemo } from '../src/cli/demo-content';
import { config, readConfig } from '../src/core/config';
import type { Db } from '../src/core/db';
import { asCabinet, client, createApp, raw } from './helpers';

let app: NestExpressApplication;
let db: Db;
const enter = async (profile: string) => {
  const r = await client(app).post('/auth/demo', { profile }).expect(200);
  return client(app, {
    cookie: (r.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!,
  });
};
beforeAll(async () => {
  ({ app, db } = await createApp());
});
afterAll(async () => {
  config().DEMO_MODE = false;
  await app.close();
  await raw.$disconnect();
});

it('refuse de démarrer si la démonstration est reliée aux vrais services', () => {
  const env = { ...process.env, DEMO_MODE: 'true' };
  expect(readConfig(env).DEMO_MODE).toBe(true);
  expect(() => readConfig({ ...env, SMTP_HOST: 'smtp.exemple.test' })).toThrow(/DEMO_MODE/);
  expect(() => readConfig({ ...env, S3_ENDPOINT: 'http://minio:9000' })).toThrow(/DEMO_MODE/);
  expect(() => readConfig({ ...process.env, DEMO_URL: 'javascript:alert(1)' })).toThrow(/DEMO_URL/);
});
it("n'existe pas dans la vraie application", async () => {
  const c = client(app);
  expect((await c.get('/auth/options').expect(200)).body).toEqual({
    signup: true,
    signupNotice: null,
    demo: false,
    demoUrl: null,
    profiles: [],
  });
  await c.post('/auth/demo', { profile: 'associe' }).expect(404);
  await prepareDemo(app);
  expect(
    await db.auth((tx) => tx.user.findUnique({ where: { email: demoEmail('plateforme') } })),
  ).toBeNull();
});
describe('en mode démonstration', () => {
  beforeAll(async () => {
    config().DEMO_MODE = true;
    await prepareDemo(app);
    await prepareDemo(app); // relancer ne fait rien
  }, 120_000);

  it('chaque profil entre en un clic, avec ses seuls droits', async () => {
    const { profiles } = (await client(app).get('/auth/options').expect(200)).body;
    expect(profiles).toHaveLength(6);
    for (const p of profiles as { key: string; email: string; role: string | null }[]) {
      const me = (await (await enter(p.key)).get('/auth/me').expect(200)).body;
      expect(me).toMatchObject({
        email: p.email,
        role: p.role,
        demo: true,
        isPlatformAdmin: !p.role,
      });
    }
    await (await enter('admin')).get('/missions').expect(403);
    await (await enter('associe')).get('/platform/cabinets').expect(403);
    await client(app).post('/auth/demo', { profile: 'inconnu' }).expect(404);
  });
  it('le tableau de bord est rempli et la piste d’audit intacte', async () => {
    const associe = await enter('associe');
    const d = (await associe.get('/dashboard').expect(200)).body;
    expect(d).toMatchObject({ inProgress: 6, late: 1, closed: 1 });
    for (const n of Object.values(d.sheets)) expect(n).toBeGreaterThan(3);
    expect(d.awaiting.total).toBeGreaterThan(0);
    expect(d.deadlines[0].days).toBeLessThan(0);
    const first = d.awaiting.sheets.find((s: { openNotes: number }) => !s.openNotes);
    await associe.post(`/worksheets/${first.id}/visas`).expect(201);
    expect(d.visasByWeek.filter((w: { count: number }) => w.count).length).toBeGreaterThan(5);
    const broken = await asCabinet(
      DEMO_CABINET_ID,
      (tx) => tx.$queryRaw`SELECT * FROM audit_verify()`,
    );
    expect(broken).toEqual([]);
  });
  it('un profil abîmé par un visiteur est remis en état', async () => {
    await db.auth(
      async (tx) => {
        const u = await tx.user.update({
          where: { email: demoEmail('chef') },
          data: { active: false, lockedUntil: new Date(Date.now() + 1e6) },
        });
        await tx.cabinetMember.updateMany({
          where: { userId: u.id },
          data: { active: false, role: 'AUDITEUR' },
        });
      },
      { cabinetId: DEMO_CABINET_ID },
    );
    await asCabinet(DEMO_CABINET_ID, (tx) =>
      tx.cabinet.update({ where: { id: DEMO_CABINET_ID }, data: { suspended: true } }),
    );
    const me = (await (await enter('chef')).get('/auth/me').expect(200)).body;
    expect(me).toMatchObject({ role: 'CHEF_MISSION', cabinetId: DEMO_CABINET_ID });
  });
  it("n'enregistre ni l'adresse IP ni le navigateur des visiteurs", async () => {
    await enter('eqcr');
    const rows = await asCabinet(DEMO_CABINET_ID, (tx) =>
      tx.auditLog.findMany({ distinct: ['ip'] }),
    );
    expect(rows.map((r) => r.ip).sort()).toEqual(['serveur', null].sort());
  });
  it('se retire de la vraie application sans rien effacer', async () => {
    expect(await retireDemo(app)).toMatch(/5 comptes fictifs fermés/);
    expect(await retireDemo(app)).toMatch(/rien à retirer/);
    const [c] = await asCabinet(DEMO_CABINET_ID, (tx) => tx.cabinet.findMany());
    expect(c!.suspended).toBe(true);
    expect(await asCabinet(DEMO_CABINET_ID, (tx) => tx.mission.count())).toBe(7);
  });
});
