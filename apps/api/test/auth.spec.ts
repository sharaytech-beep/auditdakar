import type { NestExpressApplication } from '@nestjs/platform-express';
import { hashPassword, weakness } from '../src/auth/passwords';
import { readConfig } from '../src/core/config';
import {
  currentStep,
  decrypt,
  encrypt,
  readToken,
  signToken,
  totpCode,
  verifyTotp,
} from '../src/core/crypto';
import { Db } from '../src/core/db';
import { Mailer } from '../src/core/mail';
import { client, createApp, createCabinet, PASSWORD, raw } from './helpers';

const fromBase32 = (s: string) => {
  const bits = [...s]
    .map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'))
    .join('');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
};
const cookieOf = (r: { headers: Record<string, unknown> }) =>
  (r.headers['set-cookie'] as string[])[0]!.split(';')[0]!;

describe('cryptographie et configuration', () => {
  it('respecte les vecteurs de la RFC 6238 et refuse un code déjà utilisé', () => {
    const secret = Buffer.from('12345678901234567890');
    expect(totpCode(secret, currentStep(59_000))).toBe('287082');
    expect(totpCode(secret, currentStep(1111111109_000))).toBe('081804');
    const step = verifyTotp(secret, '287082', 0, 59_000)!;
    expect(step).toBe(1);
    expect(verifyTotp(secret, '287082', step, 59_000)).toBeNull();
  });
  it('chiffre, déchiffre et détecte une altération', () => {
    const c = encrypt(Buffer.from('secret'));
    expect(decrypt(c).toString()).toBe('secret');
    c[c.length - 1]! ^= 1;
    expect(() => decrypt(c)).toThrow();
  });
  it('un lien signé expire et ne peut pas être modifié', () => {
    expect(readToken(signToken({ a: 1 }, 10))).toMatchObject({ a: 1 });
    expect(readToken(signToken({ a: 1 }, -1))).toBeNull();
    expect(readToken(`x${signToken({ a: 1 }, 10)}`)).toBeNull();
  });
  it('refuse les mots de passe faibles', () => {
    expect(weakness('Motdepasse2026!', [])).toBeTruthy();
    expect(weakness('aaaaaaaaaaaaaa', [])).toBeTruthy();
    expect(weakness('Fatou-123456', ['fatou'])).toBeTruthy();
    expect(weakness(PASSWORD, ['fatou'])).toBeNull();
  });
  it('exige les vrais services en production', () => {
    expect(() => readConfig({ ...process.env, NODE_ENV: 'production' })).toThrow(
      /REDIS_URL.*S3_ENDPOINT.*CLAMAV_HOST/,
    );
    expect(() => readConfig({ ...process.env, S3_SIGNED_URL_TTL_SECONDS: '3600' })).toThrow(
      /S3_SIGNED_URL_TTL_SECONDS/,
    );
  });
});

describe('connexion', () => {
  let app: NestExpressApplication;
  let db: Db;
  let mail: Mailer;
  let c: Awaited<ReturnType<typeof createCabinet>>;
  const lastCode = () => /: (\d{6})/.exec(mail.outbox.at(-1)!.text)![1]!;

  beforeAll(async () => {
    ({ app, db } = await createApp());
    mail = app.get(Mailer);
    c = await createCabinet(db, 'Auth');
  });
  afterAll(async () => {
    await app.close();
    await raw.$disconnect();
  });

  it('refuse toute requête sans session, sans en-tête CSRF ou sans second facteur', async () => {
    await client(app).get('/missions').expect(401);
    const r = await client(app)
      .post('/auth/login', { email: c.junior.email, password: PASSWORD })
      .expect(200);
    expect(r.body.step).toBe('PASSWORD');
    const half = client(app, { cookie: cookieOf(r) });
    expect((await half.get('/missions').expect(401)).body.code).toBe('SECOND_FACTEUR');
    await half.get('/auth/me').expect(401);
    const { default: request } = await import('supertest');
    expect(
      (await request(app.getHttpServer()).post('/api/v1/auth/login').send({}).expect(403)).body
        .code,
    ).toBe('CSRF');
  });

  it('connecte avec un code par e-mail à usage unique et change de jeton', async () => {
    const r = await client(app)
      .post('/auth/login', { email: c.junior.email, password: PASSWORD })
      .expect(200);
    const half = { cookie: cookieOf(r) };
    // Envoi en panne : message clair, et un nouveau code peut être demandé aussitôt.
    jest.spyOn(mail, 'send').mockRejectedValueOnce(new Error('SMTP en panne'));
    const down = await client(app, half).post('/auth/2fa/email').expect(503);
    expect(down.body.code).toBe('EMAIL_INDISPONIBLE');
    await client(app, half).post('/auth/2fa/email').expect(204);
    const code = lastCode();
    const full = await client(app, half)
      .post('/auth/2fa/verify', { method: 'email', code })
      .expect(200);
    expect(cookieOf(full)).not.toBe(half.cookie);
    await client(app, half).get('/auth/me').expect(401);
    const me = await client(app, { cookie: cookieOf(full) })
      .get('/auth/me')
      .expect(200);
    expect(me.body).toMatchObject({ role: 'AUDITEUR', cabinetId: c.cabinetId });
    const again = await client(app).post('/auth/login', {
      email: c.junior.email,
      password: PASSWORD,
    });
    await client(app, { cookie: cookieOf(again) })
      .post('/auth/2fa/verify', { method: 'email', code })
      .expect(401);
  });

  it('verrouille le compte après 5 échecs, même avec le bon mot de passe ensuite', async () => {
    for (let i = 0; i < 5; i++)
      await client(app)
        .post('/auth/login', { email: c.outsider.email, password: 'faux' })
        .expect(401);
    const r = await client(app)
      .post('/auth/login', { email: c.outsider.email, password: PASSWORD })
      .expect(401);
    expect(r.body.code).toBe('COMPTE_VERROUILLE');
  });

  it('super admin : Authenticator obligatoire, jamais le code par e-mail, puis nouveau mot de passe', async () => {
    const email = `root-${Date.now()}@plateforme.test`;
    const passwordHash = await hashPassword(PASSWORD);
    await db.auth((tx) =>
      tx.user.create({
        data: {
          email,
          fullName: 'Super',
          passwordHash,
          isPlatformAdmin: true,
          mustChangePassword: true,
          emailCodeEnabled: true,
        },
      }),
    );
    // Autre instance : compteur de débit neuf.
    const second = await createApp();
    try {
      const web = (p?: { cookie: string }) => client(second.app, p);
      const r = await web().post('/auth/login', { email, password: PASSWORD }).expect(200);
      expect(r.body).toMatchObject({ step: 'ENROLL', methods: [] });
      const half = { cookie: cookieOf(r) };
      await web(half).post('/auth/2fa/email').expect(403);
      await web(half).post('/auth/2fa/verify', { method: 'email', code: '123456' }).expect(403);
      const setup = await web(half).post('/auth/2fa/totp/setup').expect(200);
      expect(setup.body.qrCode).toMatch(/^data:image\/png/);
      const secret = fromBase32(setup.body.secret);
      const done = await web(half)
        .post('/auth/2fa/totp/confirm', { code: totpCode(secret, currentStep()) })
        .expect(200);
      expect(done.body.backupCodes).toHaveLength(10);
      const full = { cookie: cookieOf(done) };
      expect((await web(full).get('/platform/cabinets').expect(403)).body.code).toBe(
        'MOT_DE_PASSE_A_CHANGER',
      );
      await web(full)
        .post('/auth/password', { currentPassword: PASSWORD, newPassword: 'Harmattan-Fromager-52' })
        .expect(204);
      await web(full).get('/platform/cabinets').expect(200);
      // Aucun accès aux dossiers.
      expect((await web(full).get('/missions').expect(403)).body.code).toBe('CABINET_REQUIS');
      // Un code de secours ne sert qu'une fois.
      const backup = done.body.backupCodes[0] as string;
      for (const status of [200, 401]) {
        const l = await web()
          .post('/auth/login', { email, password: 'Harmattan-Fromager-52' })
          .expect(200);
        expect(l.body.methods).toEqual(['totp', 'backup']);
        await web({ cookie: cookieOf(l) })
          .post('/auth/2fa/verify', { method: 'backup', code: backup })
          .expect(status);
      }
      // Création d'un cabinet et acceptation de l'invitation.
      await web(full)
        .post('/platform/cabinets', {
          name: 'Nouveau Cabinet',
          country: 'SN',
          adminEmail: `a-${Date.now()}@neuf.test`,
        })
        .expect(201);
      const token = second.app.get(Mailer).outbox.at(-1)!.text.split('#')[1]!;
      await web()
        .post('/auth/invitation', { token, fullName: 'Aminata Test', password: 'court' })
        .expect(400);
      await web()
        .post('/auth/invitation', { token, fullName: 'Aminata Test', password: PASSWORD })
        .expect(204);
      await web()
        .post('/auth/invitation', { token, fullName: 'Aminata Test', password: PASSWORD })
        .expect(400);
    } finally {
      await second.app.close();
    }
  });

  it('inscription libre : rien avant la confirmation, lien à usage unique, compte existant protégé', async () => {
    const second = await createApp();
    const outbox = second.app.get(Mailer).outbox;
    const web = (p?: { cookie: string }) => client(second.app, p);
    const count = (name: string) =>
      raw.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM (SELECT set_config('app.scope', 'auth', true)) s, LATERAL (SELECT 1 FROM cabinets WHERE name = ${name}) c`.then(
        (r) => Number(r[0]!.n),
      );
    const ask = async (name: string, email: string) => {
      await web()
        .post('/auth/signup', { name, orderNumber: 'ONECCA-001', country: 'SN', email })
        .expect(204);
      expect(outbox.at(-1)!.to).toBe(email);
      return outbox.at(-1)!.text.split('#')[1]!.split('\n')[0]!;
    };
    try {
      expect((await web().get('/auth/options').expect(200)).body.signup).toBe(true);
      const name = `Inscrit ${Date.now()}`;
      const email = `fondateur-${Date.now()}@inscrit.test`;
      await web()
        .post('/auth/signup', { name, orderNumber: 'X', country: 'FR', email })
        .expect(400);
      const token = await ask(name, email);
      expect(await count(name)).toBe(0);
      const confirm = (t: string, password = PASSWORD) =>
        web().post('/auth/signup/confirm', { token: t, fullName: 'Awa Fondatrice', password });
      await confirm(`${token}x`).expect(400);
      // Un jeton signé pour un autre usage ne vaut pas inscription.
      await confirm(signToken({ op: 'get', key: 'une/cle/quelconque' }, 60)).expect(400);
      await confirm(token, 'motdepasse12').expect(400);
      await confirm(token).expect(204);
      expect((await confirm(token).expect(409)).body.code).toBe('DEJA_INSCRIT');

      const login = await web().post('/auth/login', { email, password: PASSWORD }).expect(200);
      expect(login.body.step).toBe('ENROLL');
      const half = { cookie: cookieOf(login) };
      await web(half).post('/auth/2fa/email').expect(204);
      const code = /: (\d{6})/.exec(outbox.at(-1)!.text)![1]!;
      const full = await web(half).post('/auth/2fa/verify', { method: 'email', code }).expect(200);
      const admin = web({ cookie: cookieOf(full) });
      expect((await admin.get('/auth/me').expect(200)).body).toMatchObject({
        role: 'ADMIN_CABINET',
        cabinets: [{ name }],
      });
      // Inscrit, pas encore activé : seul son dossier est ouvert.
      await admin.get('/cabinet/registration').expect(200);
      await admin.get('/cabinet/members').expect(403);

      // Même réponse pour une adresse connue, mais son mot de passe actuel est exigé.
      const other = await ask(`Second ${name}`, c.manager.email);
      expect((await confirm(other, 'Karite-Pirogue-5527').expect(400)).body.code).toBe(
        'MOT_DE_PASSE_ACTUEL',
      );
      expect(await count(`Second ${name}`)).toBe(0);
    } finally {
      await second.app.close();
    }
  });

  it('applique la matrice des rôles et garde un administrateur', async () => {
    await client(app, c.partner)
      .post('/cabinet/invitations', { email: 'x@y.test', role: 'AUDITEUR' })
      .expect(403);
    await client(app, c.admin)
      .post('/cabinet/invitations', { email: 'x@y.test', role: 'AUDITEUR' })
      .expect(204);
    await client(app, c.admin).get('/missions').expect(403);
    await client(app, c.manager).get('/audit').expect(403);
    const members = (await client(app, c.admin).get('/cabinet/members').expect(200)).body as {
      id: string;
      role: string;
    }[];
    expect(JSON.stringify(members)).not.toContain('argon2');
    const admin = members.find((m) => m.role === 'ADMIN_CABINET')!;
    expect(
      (
        await client(app, c.admin)
          .patch(`/cabinet/members/${admin.id}`, { role: 'AUDITEUR', active: true })
          .expect(409)
      ).body.code,
    ).toBe('DERNIER_ADMIN');
  });

  it('désactiver un membre coupe son accès immédiatement', async () => {
    const members = (await client(app, c.admin).get('/cabinet/members')).body as {
      id: string;
      userId: string;
    }[];
    await client(app, c.eqcr).get('/missions').expect(200);
    await client(app, c.admin)
      .patch(`/cabinet/members/${members.find((m) => m.userId === c.eqcr.id)!.id}`, {
        role: 'REVISEUR_INDEPENDANT',
        active: false,
      })
      .expect(204);
    await client(app, c.eqcr).get('/missions').expect(403);
  });
});
