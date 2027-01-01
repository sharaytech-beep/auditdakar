import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  subscriptionState,
  type acceptInvitationSchema,
  type confirmSignupSchema,
  type signupSchema,
} from '@audit/shared';
import type { User } from '@prisma/client';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import QRCode from 'qrcode';
import type { z } from 'zod';
import { config } from '../core/config';
import { context } from '../core/context';
import {
  base32,
  decrypt,
  encrypt,
  keyedHash,
  randomToken,
  readToken,
  safeEqual,
  sha256,
  signToken,
  verifyTotp,
} from '../core/crypto';
import { auditEvent, Db, type Tx } from '../core/db';
import { badRequest, conflict, forbidden, SESSION_MAX_MS } from '../core/http';
import { Mailer } from '../core/mail';
import { DEMO_CABINET_ID, DEMO_OPERATOR, DEMO_PEOPLE, demoEmail } from './demo';
import { checkPassword, hashPassword, weakness } from './passwords';

const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60_000;
const PARTIAL_MS = 15 * 60_000;
const EMAIL_CODE_MS = 10 * 60_000;
const SIGNUP_SECONDS = 24 * 3600;
type Method = 'totp' | 'email' | 'backup';

@Injectable()
export class AuthService {
  constructor(
    private readonly db: Db,
    private readonly mail: Mailer,
  ) {}

  async login(email: string, password: string) {
    const user = await this.db.auth((tx) => tx.user.findUnique({ where: { email } }));
    const valid = await checkPassword(user?.passwordHash, password);
    if (!user || !user.active) throw this.refused();
    if (user.lockedUntil && user.lockedUntil > new Date()) throw this.locked();
    if (!valid) {
      await this.fail(user, 'mot de passe');
      throw this.refused();
    }
    const step = this.has2fa(user) ? 'PASSWORD' : 'ENROLL';
    const { token } = await this.openSession(user, step);
    return { token, step, methods: this.methods(user) };
  }
  private async openSession(user: User, step: 'PASSWORD' | 'ENROLL') {
    const token = randomToken();
    const { id } = await this.db.auth((tx) =>
      tx.session.create({
        data: {
          tokenHash: sha256(token),
          userId: user.id,
          step,
          ip: context().ip,
          userAgent: context().agent.slice(0, 300),
          expiresAt: new Date(Date.now() + PARTIAL_MS),
        },
      }),
    );
    return { id, token };
  }

  /** Démonstration publique : entre avec un profil fictif, remis en état si un visiteur précédent l'a modifié. */
  async enterDemo(key: string) {
    const person = config().DEMO_MODE && [...DEMO_PEOPLE, DEMO_OPERATOR].find((p) => p.key === key);
    if (!person) throw new NotFoundException();
    const { role, fullName } = person;
    const cabinetId = DEMO_CABINET_ID;
    const user = await this.db.auth(
      async (tx) => {
        const u = await tx.user.update({
          where: { email: demoEmail(key) },
          data: {
            fullName,
            active: true,
            mustChangePassword: false,
            isPlatformAdmin: !role,
          },
        });
        if (role)
          await tx.cabinetMember.updateMany({
            where: { cabinetId, userId: u.id },
            data: { role, active: true },
          });
        return u;
      },
      { cabinetId },
    );
    const { id: sessionId } = await this.openSession(user, 'PASSWORD');
    const c = context();
    c.actor = { userId: user.id, sessionId, cabinetId, role, isPlatformAdmin: !role };
    await this.db.tenant((tx) =>
      tx.cabinet.updateMany({
        where: { id: cabinetId, suspended: true },
        data: { suspended: false },
      }),
    );
    return this.complete(user);
  }

  /** Le super admin n'a droit qu'à l'application Authenticator et aux codes de secours (D13). */
  private methods(u: User): Method[] {
    const list: Method[] = [];
    if (u.totpEnabled) list.push('totp');
    if (!u.isPlatformAdmin && (u.emailCodeEnabled || !this.has2fa(u))) list.push('email');
    if (this.has2fa(u)) list.push('backup');
    return list;
  }
  private has2fa = (u: User) => u.totpEnabled || (u.emailCodeEnabled && !u.isPlatformAdmin);

  async sendEmailCode() {
    const user = await this.me();
    if (!this.methods(user).includes('email'))
      throw forbidden("Le code par e-mail n'est pas autorisé pour ce compte");
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.db.auth(async (tx) => {
      const last = await tx.loginCode.findUnique({ where: { userId: user.id } });
      if (last && Date.now() - last.sentAt.getTime() < 30_000)
        throw conflict('CODE_DEJA_ENVOYE', 'Un code vient d’être envoyé, patientez 30 secondes');
      const data = {
        codeHash: keyedHash(`${user.id}:${code}`),
        expiresAt: new Date(Date.now() + EMAIL_CODE_MS),
        attempts: 0,
        sentAt: new Date(),
      };
      await tx.loginCode.upsert({
        where: { userId: user.id },
        create: { userId: user.id, ...data },
        update: data,
      });
    });
    try {
      await this.mail.send(
        user.email,
        'Votre code de connexion',
        `Votre code de connexion est : ${code}\n\nIl est valable 10 minutes. Ne le communiquez à personne.`,
      );
    } catch (e) {
      new Logger('E-mail').error(`Code de connexion non envoyé : ${(e as Error).message}`);
      await this.db.auth((tx) => tx.loginCode.deleteMany({ where: { userId: user.id } }));
      throw new ServiceUnavailableException({
        code: 'EMAIL_INDISPONIBLE',
        message: "Le code n'a pas pu être envoyé par e-mail. Réessayez dans un instant.",
      });
    }
  }

  async verifySecondFactor(method: Method, code: string, step: string) {
    const user = await this.me();
    if (user.lockedUntil && user.lockedUntil > new Date()) throw this.locked();
    if (!this.methods(user).includes(method))
      throw forbidden("Cette méthode n'est pas autorisée pour ce compte");
    const ok = await this.db.auth((tx) => this.consumeCode(tx, user, method, code));
    if (!ok) {
      await this.fail(user, `second facteur (${method})`);
      throw new UnauthorizedException({
        code: 'CODE_INVALIDE',
        message: 'Code incorrect ou expiré',
      });
    }
    // Première connexion avec le code par e-mail : il devient le second facteur du compte.
    let backupCodes: string[] | undefined;
    if (step === 'ENROLL' && method === 'email')
      backupCodes = await this.db.auth(async (tx) => {
        await tx.user.update({ where: { id: user.id }, data: { emailCodeEnabled: true } });
        await auditEvent(
          tx,
          'deux_fa.activation',
          { type: 'users', id: user.id },
          { methode: 'email' },
        );
        return this.newBackupCodes(tx, user.id);
      });
    return { ...(await this.complete(user)), backupCodes };
  }

  private async consumeCode(tx: Tx, user: User, method: Method, code: string): Promise<boolean> {
    if (method === 'totp') {
      const step = verifyTotp(
        decrypt(Buffer.from(user.totpSecret!, 'base64')),
        code,
        user.totpLastStep,
      );
      if (step === null) return false;
      // Mise à jour conditionnelle : le même code ne passe pas deux fois, même en parallèle.
      return (
        (
          await tx.user.updateMany({
            where: { id: user.id, totpLastStep: { lt: step } },
            data: { totpLastStep: step },
          })
        ).count === 1
      );
    }
    if (method === 'email') {
      const row = await tx.loginCode.findUnique({ where: { userId: user.id } });
      if (!row || row.expiresAt < new Date() || row.attempts >= MAX_FAILURES) return false;
      if (!safeEqual(row.codeHash, keyedHash(`${user.id}:${code}`))) {
        await tx.loginCode.update({
          where: { userId: user.id },
          data: { attempts: { increment: 1 } },
        });
        return false;
      }
      return (
        (await tx.loginCode.deleteMany({ where: { userId: user.id, codeHash: row.codeHash } }))
          .count === 1
      );
    }
    const codeHash = keyedHash(`${user.id}:${code.toUpperCase().replace(/[^A-Z0-9]/g, '')}`);
    return (
      (
        await tx.backupCode.updateMany({
          where: { userId: user.id, codeHash, usedAt: null },
          data: { usedAt: new Date() },
        })
      ).count === 1
    );
  }

  /** Session complète : nouveau jeton (contre la fixation), cabinet choisi d'office s'il est unique. */
  private async complete(user: User) {
    const { sessionId } = context().actor!;
    const token = randomToken();
    const fingerprint = sha256(context().agent);
    const { cabinetId, newDevice } = await this.db.auth(async (tx) => {
      const members = await tx.cabinetMember.findMany({
        where: { userId: user.id, active: true, cabinet: { suspended: false } },
      });
      const cabinetId = members.length === 1 ? members[0]!.cabinetId : null;
      await tx.session.update({
        where: { id: sessionId },
        data: {
          tokenHash: sha256(token),
          step: 'FULL',
          cabinetId,
          lastSeenAt: new Date(),
          expiresAt: new Date(Date.now() + SESSION_MAX_MS),
        },
      });
      await tx.user.update({
        where: { id: user.id },
        data: { failedAttempts: 0, lockedUntil: null },
      });
      const known = await tx.knownDevice.findMany({ where: { userId: user.id } });
      const isNew = !known.some((d) => d.fingerprint === fingerprint);
      if (isNew) await tx.knownDevice.create({ data: { userId: user.id, fingerprint } });
      await auditEvent(tx, 'session.connexion', { type: 'users', id: user.id });
      return { cabinetId, newDevice: isNew && known.length > 0 };
    });
    if (cabinetId) await this.auditCabinet(cabinetId, user.id, 'session.connexion');
    if (newDevice)
      await this.mail
        .send(
          user.email,
          'Connexion depuis un nouvel appareil',
          `Une connexion à votre compte vient d'avoir lieu depuis un nouvel appareil.\nAdresse IP : ${context().ip}\n\nSi ce n'est pas vous, changez votre mot de passe et prévenez votre administrateur.`,
        )
        .catch(() => undefined);
    return { token, step: 'FULL' as const };
  }
  private auditCabinet(cabinetId: string, userId: string, action: string, details = {}) {
    return this.db.auth((tx) => auditEvent(tx, action, { type: 'users', id: userId }, details), {
      cabinetId,
      userId,
    });
  }

  async setupTotp(step: string) {
    const user = await this.me();
    if (step === 'PASSWORD') throw forbidden('Terminez d’abord la connexion');
    if (user.totpEnabled)
      throw conflict('TOTP_ACTIF', "L'application Authenticator est déjà activée");
    const secret = randomBytes(20);
    await this.db.auth((tx) =>
      tx.user.update({
        where: { id: user.id },
        data: { totpSecret: encrypt(secret).toString('base64'), totpLastStep: 0 },
      }),
    );
    const issuer = config().TOTP_ISSUER;
    const uri = `otpauth://totp/${encodeURIComponent(`${issuer}:${user.email}`)}?secret=${base32(secret)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
    return {
      secret: base32(secret),
      qrCode: await QRCode.toDataURL(uri, { margin: 1, width: 220 }),
    };
  }

  async confirmTotp(code: string, step: string) {
    const user = await this.me();
    if (step === 'PASSWORD' || user.totpEnabled || !user.totpSecret)
      throw forbidden('Activation impossible');
    const accepted = verifyTotp(decrypt(Buffer.from(user.totpSecret, 'base64')), code, 0);
    if (accepted === null)
      throw badRequest('CODE_INVALIDE', "Code incorrect : vérifiez l'heure de votre téléphone");
    const backupCodes = await this.db.auth(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { totpEnabled: true, totpLastStep: accepted },
      });
      await auditEvent(
        tx,
        'deux_fa.activation',
        { type: 'users', id: user.id },
        { methode: 'totp' },
      );
      return this.newBackupCodes(tx, user.id);
    });
    const session = step === 'ENROLL' ? await this.complete(user) : null;
    return { backupCodes, token: session?.token };
  }

  private async newBackupCodes(tx: Tx, userId: string) {
    const codes = Array.from({ length: 10 }, () => base32(randomBytes(7)).slice(0, 10));
    await tx.backupCode.deleteMany({ where: { userId } });
    await tx.backupCode.createMany({
      data: codes.map((c) => ({ userId, codeHash: keyedHash(`${userId}:${c}`) })),
    });
    return codes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`);
  }

  async acceptInvitation(input: z.infer<typeof acceptInvitationSchema>) {
    const tokenHash = sha256(input.token);
    const invitation = await this.db.auth((tx) =>
      tx.invitation.findFirst({
        where: { tokenHash, acceptedAt: null, expiresAt: { gt: new Date() } },
      }),
    );
    if (!invitation)
      throw badRequest(
        'INVITATION_INVALIDE',
        "Cette invitation n'est plus valable, demandez-en une nouvelle",
      );
    const account = await this.account(invitation.email, input, 'invitation');
    await this.db.auth(
      async (tx) => {
        const taken = await tx.invitation.updateMany({
          where: { id: invitation.id, acceptedAt: null },
          data: { acceptedAt: new Date() },
        });
        if (!taken.count)
          throw badRequest(
            'INVITATION_INVALIDE',
            "Cette invitation n'est plus valable, demandez-en une nouvelle",
          );
        const user = await account(tx);
        await tx.cabinetMember.upsert({
          where: { cabinetId_userId: { cabinetId: invitation.cabinetId, userId: user.id } },
          create: { cabinetId: invitation.cabinetId, userId: user.id, role: invitation.role },
          update: { role: invitation.role, active: true, admin: false },
        });
      },
      { cabinetId: invitation.cabinetId },
    );
  }

  /**
   * Compte rattaché à une adresse confirmée par e-mail. S'il existe déjà (autre cabinet), son mot de passe actuel est
   * exigé et n'est jamais remplacé. Renvoie la création à faire dans la transaction de l'appelant.
   */
  private async account(
    email: string,
    input: { fullName: string; password: string },
    reason: string,
  ): Promise<(tx: Tx) => Promise<User>> {
    const existing = await this.db.auth((tx) => tx.user.findUnique({ where: { email } }));
    if (existing) {
      if (existing.lockedUntil && existing.lockedUntil > new Date()) throw this.locked();
      if (!(await checkPassword(existing.passwordHash, input.password))) {
        await this.fail(existing, reason);
        throw badRequest(
          'MOT_DE_PASSE_ACTUEL',
          'Un compte existe déjà avec cette adresse : saisissez son mot de passe actuel',
        );
      }
      return async () => existing;
    }
    this.assertStrong(input.password, email, input.fullName);
    const passwordHash = await hashPassword(input.password);
    return (tx) => tx.user.create({ data: { email, fullName: input.fullName, passwordHash } });
  }

  // --- Inscription libre d'un cabinet
  signupOpen = () => config().SIGNUP_ENABLED && !config().DEMO_MODE;
  /** La demande voyage dans le lien signé : aucun cabinet n'est créé pour une adresse non confirmée. */
  async signup(input: z.infer<typeof signupSchema>) {
    if (!this.signupOpen()) throw this.signupClosed();
    if (
      input.planId &&
      !(await this.db.auth((tx) =>
        tx.plan.count({ where: { id: input.planId!, published: true } }),
      ))
    )
      throw badRequest('FORMULE', "Cette formule n'est plus proposée");
    const token = signToken({ op: 'signup', id: randomUUID(), ...input }, SIGNUP_SECONDS);
    try {
      // Jeton après « # » : il n'atteint jamais les journaux du serveur.
      await this.mail.send(
        input.email,
        "Confirmez l'inscription de votre cabinet",
        `Vous avez demandé l'inscription du cabinet ${input.name}.\n\nConfirmez votre adresse et choisissez votre mot de passe (lien valable 24 heures, à usage unique) :\n${config().WEB_URL}/inscription#${token}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message : rien ne sera créé.`,
      );
    } catch (e) {
      new Logger('E-mail').error(`Inscription non envoyée : ${(e as Error).message}`);
      throw new ServiceUnavailableException({
        code: 'EMAIL_INDISPONIBLE',
        message: "L'e-mail de confirmation n'a pas pu partir. Réessayez dans un instant.",
      });
    }
  }
  async confirmSignup(input: z.infer<typeof confirmSignupSchema>) {
    if (!this.signupOpen()) throw this.signupClosed();
    const request = readToken<z.infer<typeof signupSchema> & { op: string; id: string }>(
      input.token,
    );
    if (request?.op !== 'signup')
      throw badRequest('LIEN_INVALIDE', "Ce lien n'est plus valable, recommencez l'inscription");
    const { id, name, orderNumber, country, email, partner, planId } = request;
    const account = await this.account(email, input, 'inscription');
    await this.db.auth(
      async (tx) => {
        // L'identifiant du cabinet est dans le lien : un second usage ne peut pas créer un second cabinet.
        const { count } = await tx.cabinet.createMany({
          data: [
            {
              id,
              name,
              orderNumber,
              country,
              planId,
              status: 'DOSSIER',
              signatoryName: partner ? input.fullName : null,
            },
          ],
          skipDuplicates: true,
        });
        if (!count) throw conflict('DEJA_INSCRIT', 'Ce cabinet est déjà inscrit : connectez-vous');
        const user = await account(tx);
        await tx.cabinetMember.create({
          data: {
            cabinetId: id,
            userId: user.id,
            role: partner ? 'ASSOCIE' : 'ADMIN_CABINET',
            admin: partner,
          },
        });
        await auditEvent(tx, 'cabinet.inscription', { type: 'cabinets', id }, { email });
      },
      { cabinetId: id },
    );
  }
  private signupClosed = () => forbidden("L'inscription libre n'est pas ouverte");

  async profile() {
    const user = await this.me();
    const members = await this.db.auth((tx) =>
      tx.cabinetMember.findMany({
        where: { userId: user.id, active: true, cabinet: { suspended: false } },
        include: { cabinet: true },
      }),
    );
    const a = context().actor!;
    const cabinet = members.find((m) => m.cabinetId === a.cabinetId)?.cabinet;
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      isPlatformAdmin: user.isPlatformAdmin,
      mustChangePassword: user.mustChangePassword,
      totpEnabled: user.totpEnabled,
      demo: config().DEMO_MODE,
      cabinetId: a.cabinetId,
      role: a.role,
      admin: a.admin ?? false,
      cabinetStatus: cabinet?.status ?? null,
      subscription: cabinet ? subscriptionState(cabinet) : null,
      cabinets: members.map((m) => ({ id: m.cabinetId, name: m.cabinet.name, role: m.role })),
    };
  }

  async selectCabinet(cabinetId: string) {
    const a = context().actor!;
    await this.db.auth(async (tx) => {
      const m = await tx.cabinetMember.findFirst({
        where: { cabinetId, userId: a.userId, active: true, cabinet: { suspended: false } },
      });
      if (!m) throw forbidden("Vous n'êtes pas membre de ce cabinet");
      await tx.session.update({ where: { id: a.sessionId }, data: { cabinetId } });
    });
    await this.auditCabinet(cabinetId, a.userId, 'session.connexion');
  }

  async changePassword(current: string, next: string) {
    const user = await this.me();
    if (user.lockedUntil && user.lockedUntil > new Date()) throw this.locked();
    if (!(await checkPassword(user.passwordHash, current))) {
      await this.fail(user, 'changement de mot de passe');
      throw badRequest('MOT_DE_PASSE_ACTUEL', 'Mot de passe actuel incorrect');
    }
    this.assertStrong(next, user.email, user.fullName);
    const passwordHash = await hashPassword(next);
    await this.db.auth(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash, mustChangePassword: false },
      });
      await tx.session.deleteMany({
        where: { userId: user.id, id: { not: context().actor!.sessionId } },
      });
      await auditEvent(tx, 'compte.mot_de_passe', { type: 'users', id: user.id });
    });
  }

  sessions() {
    const a = context().actor!;
    return this.db.auth(async (tx) =>
      (
        await tx.session.findMany({
          where: { userId: a.userId, step: 'FULL', expiresAt: { gt: new Date() } },
          orderBy: { lastSeenAt: 'desc' },
        })
      ).map((s) => ({
        id: s.id,
        ip: s.ip,
        userAgent: s.userAgent,
        createdAt: s.createdAt,
        lastSeenAt: s.lastSeenAt,
        current: s.id === a.sessionId,
      })),
    );
  }
  async logout(all: boolean) {
    const a = context().actor!;
    await this.db.auth(async (tx) => {
      await tx.session.deleteMany({ where: all ? { userId: a.userId } : { id: a.sessionId } });
      await auditEvent(tx, 'session.deconnexion', { type: 'users', id: a.userId }, { tous: all });
    });
  }

  private assertStrong(password: string, email: string, name: string) {
    const reason = weakness(password, [email.split('@')[0]!, ...name.split(/\s+/)]);
    if (reason) throw badRequest('MOT_DE_PASSE_FAIBLE', reason);
  }
  private me() {
    return this.db.auth((tx) =>
      tx.user.findUniqueOrThrow({ where: { id: context().actor!.userId } }),
    );
  }
  /** Validé dans sa propre transaction : l'échec reste compté même si la requête est refusée. */
  private async fail(user: User, reason: string) {
    await this.db.auth(
      async (tx) => {
        const u = await tx.user.update({
          where: { id: user.id },
          data: { failedAttempts: { increment: 1 } },
        });
        const lock = u.failedAttempts >= MAX_FAILURES;
        if (lock)
          await tx.user.update({
            where: { id: user.id },
            data: { failedAttempts: 0, lockedUntil: new Date(Date.now() + LOCK_MS) },
          });
        await auditEvent(
          tx,
          lock ? 'session.verrouillage' : 'session.echec',
          { type: 'users', id: user.id },
          { motif: reason },
        );
      },
      { userId: user.id },
    );
  }
  private refused = () =>
    new UnauthorizedException({
      code: 'IDENTIFIANTS',
      message: 'E-mail ou mot de passe incorrect',
    });
  private locked = () =>
    new UnauthorizedException({
      code: 'COMPTE_VERROUILLE',
      message: 'Trop de tentatives : compte verrouillé pendant 15 minutes',
    });
}
