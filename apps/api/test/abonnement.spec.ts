import type { NestExpressApplication } from '@nestjs/platform-express';
import { DAY_MS } from '@audit/shared';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { hashPassword } from '../src/auth/passwords';
import { requestContext } from '../src/core/context';
import { randomToken, sha256 } from '../src/core/crypto';
import { Db } from '../src/core/db';
import { Mailer } from '../src/core/mail';
import { Reminders } from '../src/subscriptions/reminders';
import {
  asCabinet,
  client,
  createApp,
  createCabinet,
  createMission,
  PASSWORD,
  raw,
} from './helpers';

const PDF = Buffer.from('%PDF-1.4\n%%EOF\n');
type Platform = (tx: Parameters<Parameters<Db['tenant']>[0]>[0]) => Promise<unknown>;

describe('inscription analysée et abonnement', () => {
  let app: NestExpressApplication;
  let db: Db;
  let operator: ReturnType<typeof client>;
  let operatorEmail: string;
  let outbox: Mailer['outbox'];
  /** Écrit avec le contexte de la plateforme, seul à pouvoir changer une échéance. */
  const platform = (fn: Platform) =>
    raw.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.scope', 'platform', true)`;
      await fn(tx as never);
    });
  const session = (userId: string, cabinetId: string | null) => {
    const token = randomToken();
    return requestContext
      .run({ ip: '', agent: 'test' }, () =>
        db.auth((tx) =>
          tx.session.create({
            data: {
              tokenHash: sha256(token),
              userId,
              cabinetId,
              step: 'FULL',
              expiresAt: new Date(Date.now() + 3600_000),
            },
          }),
        ),
      )
      .then(() => client(app, { cookie: `audit_session=${token}` }));
  };
  const attach = (cookie: string, kind: string, data = PDF) =>
    request(app.getHttpServer())
      .put(`/api/v1/cabinet/registration/documents/${kind}`)
      .set('x-requested-with', 'audit')
      .set('Cookie', cookie)
      .attach('file', data, 'attestation.pdf');

  /** Inscription complète d'un cabinet, jusqu'à sa première session. */
  const signup = async (partner: boolean) => {
    const name = `Nouveau ${randomUUID().slice(0, 8)}`;
    const email = `fondateur-${randomUUID().slice(0, 8)}@inscrit.test`;
    await client(app)
      .post('/auth/signup', {
        name,
        orderNumber: 'ONECCA-1',
        country: 'SN',
        email,
        partner,
        planId: 'ESSENTIEL',
      })
      .expect(204);
    const token = outbox.at(-1)!.text.split('#')[1]!.split('\n')[0]!;
    await client(app)
      .post('/auth/signup/confirm', { token, fullName: 'Awa Fondatrice', password: PASSWORD })
      .expect(204);
    const member = await db.auth((tx) =>
      tx.cabinetMember.findFirstOrThrow({ where: { user: { email } } }),
    );
    const cookieToken = randomToken();
    await requestContext.run({ ip: '', agent: 'test' }, () =>
      db.auth((tx) =>
        tx.session.create({
          data: {
            tokenHash: sha256(cookieToken),
            userId: member.userId,
            cabinetId: member.cabinetId,
            step: 'FULL',
            expiresAt: new Date(Date.now() + 3600_000),
          },
        }),
      ),
    );
    const cookie = `audit_session=${cookieToken}`;
    return { name, email, cookie, cabinetId: member.cabinetId, web: client(app, { cookie }) };
  };
  const FILE = {
    orderNumber: 'ONECCA-1',
    taxId: '1234',
    tradeRegister: 'SN-1',
    address: 'Dakar',
    phone: '+221 00',
    signatoryName: 'Awa Fondatrice',
    planId: 'CABINET',
  };
  const complete = async (c: Awaited<ReturnType<typeof signup>>) => {
    await c.web.put('/cabinet/registration', { name: c.name, ...FILE }).expect(204);
    await attach(c.cookie, 'ORDRE').expect(204);
    await attach(c.cookie, 'RCCM').expect(204);
    await c.web.post('/cabinet/registration/submit').expect(204);
  };

  beforeAll(async () => {
    const x = await createApp();
    app = x.app;
    db = x.db;
    outbox = app.get(Mailer).outbox;
    operatorEmail = `plateforme-${randomUUID().slice(0, 8)}@audit.test`;
    const passwordHash = await hashPassword(PASSWORD);
    const u = await requestContext.run({ ip: '', agent: 'test' }, () =>
      db.auth((tx) =>
        tx.user.create({
          data: {
            email: operatorEmail,
            fullName: 'Plateforme',
            passwordHash,
            isPlatformAdmin: true,
          },
        }),
      ),
    );
    operator = await session(u.id, null);
  });
  afterAll(async () => {
    await app.close();
    await raw.$disconnect();
  });

  it('un cabinet inscrit complète son dossier, attend, puis travaille une fois activé', async () => {
    const c = await signup(true);
    expect((await c.web.get('/auth/me').expect(200)).body).toMatchObject({
      role: 'ASSOCIE',
      admin: true,
      cabinetStatus: 'DOSSIER',
    });
    // Rien d'autre que son dossier n'est ouvert.
    for (const url of ['/missions', '/cabinet/members', '/subscription', '/chart'])
      await c.web.get(url).expect((r) => expect([403, 404]).toContain(r.status));
    expect((await c.web.get('/missions').expect(403)).body.code).toBe('CABINET_EN_ATTENTE');
    expect((await c.web.post('/cabinet/registration/submit').expect(400)).body.title).toContain(
      'NINEA',
    );
    await attach(c.cookie, 'ORDRE', Buffer.from('<script>')).expect(400);
    await attach(c.cookie, 'AUTRE').expect(400);
    await operator
      .post(`/platform/cabinets/${c.cabinetId}/decision`, { decision: 'ACTIVER' })
      .expect(409);

    await complete(c);
    expect(outbox.at(-1)).toMatchObject({ subject: `Cabinet à analyser : ${c.name}` });
    // Dossier envoyé : plus aucune modification.
    await c.web.put('/cabinet/registration', { name: 'Autre', ...FILE }).expect(409);
    await attach(c.cookie, 'RCCM').expect(409);

    const decide = (body: object) =>
      operator.post(`/platform/cabinets/${c.cabinetId}/decision`, body);
    const detail = (await operator.get(`/platform/cabinets/${c.cabinetId}`).expect(200)).body;
    expect(detail.admins).toEqual([{ fullName: 'Awa Fondatrice', email: c.email }]);
    expect(JSON.stringify(detail)).not.toContain('objectKey');
    const link = await operator
      .post(`/platform/cabinets/${c.cabinetId}/documents/${detail.documents[0].id}/link`)
      .expect(200);
    expect(link.body.url).toBeTruthy();
    await c.web
      .post(`/platform/cabinets/${c.cabinetId}/decision`, { decision: 'ACTIVER' })
      .expect(403);

    await decide({ decision: 'COMPLEMENT', message: 'court' }).expect(400);
    await decide({ decision: 'COMPLEMENT', message: "L'attestation est illisible" }).expect(204);
    expect(outbox.at(-1)).toMatchObject({ to: c.email });
    expect(outbox.at(-1)!.text).toContain("L'attestation est illisible");
    await attach(c.cookie, 'ORDRE').expect(204);
    await c.web.post('/cabinet/registration/submit').expect(204);
    await decide({ decision: 'ACTIVER' }).expect(204);
    await decide({ decision: 'ACTIVER' }).expect(409);

    // L'associé signataire gère les comptes ET voit les dossiers.
    await c.web.get('/missions').expect(200);
    await c.web.get('/cabinet/members').expect(200);
    const me = (await c.web.get('/auth/me').expect(200)).body;
    expect(me).toMatchObject({ cabinetStatus: 'ACTIF', subscription: { state: 'ESSAI' } });
    const history = (await operator.get(`/platform/cabinets/${c.cabinetId}`)).body.history;
    expect(history).toHaveLength(2);
    const trail = (await c.web.get('/audit').expect(200)).body.rows as { action: string }[];
    expect(trail.map((r) => r.action)).toContain('cabinet.decision');
  });

  it("un cabinet ne peut ni s'activer ni se prolonger, même en SQL direct", async () => {
    const c = await signup(false);
    expect((await c.web.get('/auth/me')).body).toMatchObject({
      role: 'ADMIN_CABINET',
      admin: false,
    });
    for (const data of [
      { status: 'ACTIF' },
      { paidUntil: new Date('2099-01-01') },
      { trialEndsAt: new Date('2099-01-01') },
    ])
      await expect(
        asCabinet(c.cabinetId, (tx) => tx.cabinet.update({ where: { id: c.cabinetId }, data })),
      ).rejects.toThrow(/Réservé à la plateforme/);
    await expect(
      asCabinet(c.cabinetId, (tx) =>
        tx.payment.create({
          data: {
            cabinetId: c.cabinetId,
            planId: 'CABINET',
            months: 12,
            amount: 1n,
            method: 'WAVE',
            reference: 'x',
            status: 'CONFIRME',
            declaredBy: randomUUID(),
          },
        }),
      ),
    ).rejects.toThrow(/row-level security/);
    const touched = await asCabinet(c.cabinetId, (tx) =>
      tx.plan.updateMany({ data: { monthlyPrice: 0n } }),
    );
    expect(touched.count).toBe(0);
    await complete(c);
    await operator
      .post(`/platform/cabinets/${c.cabinetId}/decision`, {
        decision: 'REFUSER',
        message: "Cabinet absent du tableau de l'Ordre",
      })
      .expect(204);
    expect((await c.web.get('/cabinet/registration').expect(200)).body).toMatchObject({
      status: 'REFUSE',
      reviewMessage: "Cabinet absent du tableau de l'Ordre",
    });
    await c.web.get('/cabinet/members').expect(403);
  });

  it('formules, paiement confirmé, lecture seule et limites', async () => {
    const plan = (b: object) => ({
      name: 'Essentiel',
      description: 'x',
      monthlyPrice: null,
      yearlyPrice: null,
      maxUsers: 6,
      maxMissions: 1,
      onPremise: false,
      published: true,
      ...b,
    });
    const c = await createCabinet(db, 'Abonne');
    const admin = client(app, c.admin);
    const partner = client(app, c.partner);
    await admin.put('/platform/plans/ESSENTIEL', plan({})).expect(403);
    await operator.put('/platform/plans/ESSENTIEL', plan({})).expect(200);
    await operator.put('/platform/settings', { paymentInstructions: 'Wave : 00 000' }).expect(204);

    // Sans formule (cabinets déjà ouverts, installation sur site) : aucune limite.
    expect((await admin.get('/subscription').expect(200)).body).toMatchObject({ state: 'LIBRE' });
    await partner.get('/subscription').expect(403);
    const pay = { planId: 'ESSENTIEL', months: 12, method: 'WAVE', reference: 'REF-1' };
    expect((await admin.post('/subscription/payments', pay).expect(400)).body.code).toBe(
      'SUR_DEVIS',
    );
    await operator
      .put('/platform/plans/ESSENTIEL', plan({ monthlyPrice: '10000', yearlyPrice: '100000' }))
      .expect(200);
    expect(
      (await client(app).get('/plans').expect(200)).body.find(
        (p: { id: string }) => p.id === 'ESSENTIEL',
      ).yearlyPrice,
    ).toBe('100000');

    const { missionId } = await createMission(app, c);
    // Échu depuis 20 jours : lecture et export permis, écriture refusée.
    await platform((tx) =>
      tx.cabinet.update({
        where: { id: c.cabinetId },
        data: { planId: 'ESSENTIEL', trialEndsAt: new Date(Date.now() - 20 * DAY_MS) },
      }),
    );
    await partner.get('/missions').expect(200);
    expect((await partner.post('/entities', { name: 'X' }).expect(403)).body.code).toBe(
      'ABONNEMENT_ECHU',
    );
    await partner.post(`/missions/${missionId}/export`).expect(202);

    await admin.post('/subscription/payments', pay).expect(204);
    await admin.post('/subscription/payments', pay).expect(409);
    const current = (await admin.get('/subscription').expect(200)).body;
    expect(current).toMatchObject({
      state: 'LECTURE_SEULE',
      paymentInstructions: 'Wave : 00 000',
      usage: { users: 6, missions: 1 },
      payments: [{ amount: '100000', status: 'DECLARE' }],
    });
    const id = current.payments[0].id;
    await admin.post(`/platform/payments/${id}/decision`, { accept: true }).expect(403);
    await operator.post(`/platform/payments/${id}/decision`, { accept: false }).expect(400);
    await operator.post(`/platform/payments/${id}/decision`, { accept: true }).expect(204);
    await operator.post(`/platform/payments/${id}/decision`, { accept: true }).expect(409);
    const after = (await admin.get('/subscription').expect(200)).body;
    expect(after.state).toBe('ACTIF');
    const days = (new Date(after.endsAt).getTime() - Date.now()) / DAY_MS;
    expect(Math.round(days)).toBeGreaterThanOrEqual(365);
    expect(Math.round(days)).toBeLessThanOrEqual(366);
    await partner.post('/entities', { name: 'Y' }).expect(201);

    // Limites de la formule : 6 personnes et 1 mission par an.
    for (const r of [
      await admin.post('/cabinet/invitations', { email: 'z@y.test', role: 'AUDITEUR' }),
      await partner.post('/missions', {
        mandateId: (await asCabinet(c.cabinetId, (tx) => tx.mandate.findFirstOrThrow())).id,
        fiscalYear: 2027,
        startsOn: '2027-01-01',
        endsOn: '2027-12-31',
        materiality: '5000000',
        planningMateriality: '3500000',
        trivialThreshold: '250000',
        variationPercent: 10,
        visaLevels: 3,
        eqcrRequired: false,
      }),
    ])
      expect(r.body).toMatchObject({ status: 409, code: 'LIMITE_FORMULE' });

    // Accord particulier fixé par la plateforme.
    await operator
      .put(`/platform/cabinets/${c.cabinetId}/subscription`, { planId: null, paidUntil: null })
      .expect(204);
    await admin.post('/cabinet/invitations', { email: 'z@y.test', role: 'AUDITEUR' }).expect(204);
  });

  it('un seul rappel par échéance', async () => {
    const c = await createCabinet(db, 'Rappel');
    const end = Date.now() + 3 * DAY_MS;
    await platform((tx) =>
      tx.cabinet.update({
        where: { id: c.cabinetId },
        data: { planId: 'CABINET', paidUntil: new Date(end) },
      }),
    );
    const sent = () => outbox.filter((m) => m.to === c.admin.email).map((m) => m.subject);
    const run = (now: number) =>
      requestContext.run({ ip: '', agent: 'test' }, () => app.get(Reminders).run(now));
    await run(Date.now());
    await run(Date.now());
    expect(sent()).toEqual(['Votre abonnement arrive à échéance']);
    await run(end + DAY_MS);
    await run(end + 16 * DAY_MS);
    expect(sent()).toEqual([
      'Votre abonnement arrive à échéance',
      'Votre abonnement est échu',
      'Vos dossiers sont en lecture seule',
    ]);
  });

  it("l'administration se donne à un associé, jamais à un autre rôle", async () => {
    const c = await createCabinet(db, 'Cumul');
    const admin = client(app, c.admin);
    const members = (await admin.get('/cabinet/members').expect(200)).body as {
      id: string;
      role: string;
    }[];
    const id = (role: string) => members.find((m) => m.role === role)!.id;
    await admin
      .patch(`/cabinet/members/${id('AUDITEUR')}`, { role: 'AUDITEUR', active: true, admin: true })
      .expect(400);
    await client(app, c.partner).get('/cabinet/invitations').expect(403);
    await admin
      .patch(`/cabinet/members/${id('ASSOCIE')}`, { role: 'ASSOCIE', active: true, admin: true })
      .expect(204);
    await client(app, c.partner).get('/cabinet/invitations').expect(200);
    // L'associé administrateur suffit : l'autre administrateur peut partir.
    await client(app, c.partner)
      .patch(`/cabinet/members/${id('ADMIN_CABINET')}`, { role: 'ADMIN_CABINET', active: false })
      .expect(204);
  });
});
