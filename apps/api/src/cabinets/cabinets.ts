import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  Patch,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import {
  createCabinetSchema,
  inviteSchema,
  ROLE_LABELS,
  subscriptionState,
  updateCabinetSchema,
  updateMemberSchema,
  type GlobalRole,
} from '@audit/shared';
import type { z } from 'zod';
import { config } from '../core/config';
import { actor } from '../core/context';
import { randomToken, sha256 } from '../core/crypto';
import { auditEvent, Db } from '../core/db';
import { badRequest, Can, conflict, DocBody, Id, PlatformOnly, ZBody } from '../core/http';
import { Mailer } from '../core/mail';
import { Storage } from '../core/storage';
import { quotaReached } from '../subscriptions/quota';
import { matchesType } from '../documents/scan';

const INVITATION_MS = 72 * 3600_000;

@Injectable()
export class CabinetsService {
  constructor(
    private readonly db: Db,
    private readonly mail: Mailer,
    private readonly storage: Storage,
  ) {}

  // --- Plateforme (sans aucun accès aux dossiers)
  list() {
    return this.db.platform(async (tx) => {
      const rows = await tx.cabinet.findMany({
        orderBy: { name: 'asc' },
        include: {
          plan: { select: { name: true } },
          _count: { select: { members: true, payments: { where: { status: 'DECLARE' } } } },
        },
      });
      return rows.map(({ _count, plan, ...c }) => ({
        id: c.id,
        name: c.name,
        orderNumber: c.orderNumber,
        country: c.country,
        suspended: c.suspended,
        status: c.status,
        createdAt: c.createdAt,
        submittedAt: c.submittedAt,
        plan: plan?.name ?? null,
        subscription: subscriptionState(c),
        members: _count.members,
        pendingPayments: _count.payments,
      }));
    });
  }
  async create(input: z.infer<typeof createCabinetSchema>) {
    const token = randomToken();
    const cabinet = await this.db.platform(async (tx) => {
      const { adminEmail, ...data } = input;
      const c = await tx.cabinet.create({ data });
      await tx.invitation.create({
        data: {
          cabinetId: c.id,
          email: adminEmail,
          role: 'ADMIN_CABINET',
          tokenHash: sha256(token),
          expiresAt: new Date(Date.now() + INVITATION_MS),
        },
      });
      return c;
    });
    await this.sendInvitation(input.adminEmail, cabinet.name, 'ADMIN_CABINET', token);
    return cabinet;
  }
  suspend(id: string, suspended: boolean) {
    return this.db.platform((tx) => tx.cabinet.update({ where: { id }, data: { suspended } }));
  }

  // --- Cabinet courant
  current() {
    return this.db.tenant((tx) =>
      tx.cabinet.findUniqueOrThrow({ where: { id: actor().cabinetId } }),
    );
  }
  update(data: z.infer<typeof updateCabinetSchema>) {
    return this.db.tenant((tx) => tx.cabinet.update({ where: { id: actor().cabinetId }, data }));
  }
  /** Repris en tête des PDF. L'ancien fichier est effacé seulement une fois le nouveau enregistré. */
  async setLogo(data?: Buffer) {
    const mime = ['image/png', 'image/jpeg'].find((m) => data && matchesType(data, m));
    if (data && !mime) throw badRequest('LOGO_INVALIDE', 'Logo attendu : image PNG ou JPEG');
    const logoKey = data ? `${actor().cabinetId}/logo/${randomToken()}` : null;
    if (data) await this.storage.put(logoKey!, data, mime!);
    const previous = await this.db.tenant(async (tx) => {
      const where = { id: actor().cabinetId };
      const before = await tx.cabinet.findUniqueOrThrow({ where });
      await tx.cabinet.update({ where, data: { logoKey } });
      return before.logoKey;
    });
    if (previous) await this.storage.remove(previous);
  }
  async logo() {
    const { logoKey } = await this.current();
    if (!logoKey) return { image: null };
    const data = await this.storage.get(logoKey);
    const mime = matchesType(data, 'image/png') ? 'image/png' : 'image/jpeg';
    return { image: `data:${mime};base64,${data.toString('base64')}` };
  }
  members() {
    return this.db.tenant(async (tx) => {
      const rows = await tx.cabinetMember.findMany({
        include: { user: true },
        orderBy: { user: { fullName: 'asc' } },
      });
      return rows.map((m) => ({
        id: m.id,
        userId: m.userId,
        role: m.role,
        admin: m.admin,
        active: m.active,
        createdAt: m.createdAt,
        fullName: m.user.fullName,
        email: m.user.email,
        twoFactor: m.user.totpEnabled ? 'TOTP' : m.user.emailCodeEnabled ? 'EMAIL' : null,
      }));
    });
  }
  invitations() {
    return this.db.tenant((tx) =>
      tx.invitation.findMany({
        where: { acceptedAt: null },
        orderBy: { createdAt: 'desc' },
        select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
      }),
    );
  }
  async invite(email: string, role: GlobalRole) {
    const token = randomToken();
    const name = await this.db.tenant(async (tx) => {
      const existing = await tx.cabinetMember.findFirst({
        where: { active: true, user: { email } },
      });
      if (existing) throw conflict('DEJA_MEMBRE', 'Cette personne fait déjà partie du cabinet');
      await tx.invitation.deleteMany({ where: { email, acceptedAt: null } });
      const full = await quotaReached(tx, 'users');
      if (full) throw conflict('LIMITE_FORMULE', full);
      const i = await tx.invitation.create({
        data: {
          cabinetId: actor().cabinetId,
          email,
          role,
          tokenHash: sha256(token),
          expiresAt: new Date(Date.now() + INVITATION_MS),
        },
      });
      await auditEvent(tx, 'invitation.envoi', { type: 'invitations', id: i.id }, { email, role });
      return (await tx.cabinet.findUniqueOrThrow({ where: { id: actor().cabinetId } })).name;
    });
    await this.sendInvitation(email, name, role, token);
  }
  async updateMember(id: string, data: z.infer<typeof updateMemberSchema>) {
    await this.db.tenant(async (tx) => {
      const before = await tx.cabinetMember.findUniqueOrThrow({ where: { id } });
      const full = data.active && !before.active && (await quotaReached(tx, 'users'));
      if (full) throw conflict('LIMITE_FORMULE', full);
      const member = await tx.cabinetMember.update({ where: { id }, data });
      const admins = await tx.cabinetMember.count({
        where: { active: true, OR: [{ role: 'ADMIN_CABINET' }, { admin: true }] },
      });
      if (!admins)
        throw conflict('DERNIER_ADMIN', 'Le cabinet doit garder au moins un administrateur actif');
      return member;
    });
  }
  /** Perte du téléphone : l'utilisateur refera l'activation à sa prochaine connexion. */
  async reset2fa(memberId: string) {
    const m = await this.db.tenant((tx) =>
      tx.cabinetMember.findUniqueOrThrow({ where: { id: memberId } }),
    );
    await this.db.auth(
      async (tx) => {
        const user = await tx.user.findUniqueOrThrow({
          where: { id: m.userId },
          include: { members: { where: { active: true } } },
        });
        // Un administrateur ne peut pas affaiblir un compte qui ouvre aussi un autre cabinet ou la plateforme.
        if (user.isPlatformAdmin || user.members.some((x) => x.cabinetId !== actor().cabinetId))
          throw conflict(
            'COMPTE_PARTAGE',
            "Ce compte donne accès à un autre cabinet : seul l'administrateur de la plateforme peut réinitialiser sa double authentification",
          );
        await tx.user.update({
          where: { id: m.userId },
          data: { totpEnabled: false, totpSecret: null, totpLastStep: 0, emailCodeEnabled: false },
        });
        await tx.backupCode.deleteMany({ where: { userId: m.userId } });
        await tx.session.deleteMany({ where: { userId: m.userId } });
        await auditEvent(tx, 'deux_fa.reinitialisation', { type: 'users', id: m.userId });
      },
      { cabinetId: actor().cabinetId },
    );
  }
  private sendInvitation(email: string, cabinet: string, role: GlobalRole, token: string) {
    // Jeton après « # » : il n'atteint jamais les journaux du serveur.
    return this.mail.send(
      email,
      `Invitation à rejoindre ${cabinet}`,
      `Vous êtes invité à rejoindre ${cabinet} en tant que : ${ROLE_LABELS[role]}.\n\nCréez votre compte (lien valable 72 heures, à usage unique) :\n${config().WEB_URL}/invitation#${token}`,
    );
  }
}

@ApiTags('Administration de la plateforme')
@PlatformOnly()
@Controller('platform/cabinets')
export class PlatformController {
  constructor(private readonly s: CabinetsService) {}
  @Get() list() {
    return this.s.list();
  }
  @Post() @DocBody(createCabinetSchema) create(
    @ZBody(createCabinetSchema) b: z.infer<typeof createCabinetSchema>,
  ) {
    return this.s.create(b);
  }
  @Put(':id/suspension') suspend(@Id() id: string) {
    return this.s.suspend(id, true);
  }
  @Put(':id/activation') activate(@Id() id: string) {
    return this.s.suspend(id, false);
  }
}

@ApiTags('Cabinet et utilisateurs')
@Controller('cabinet')
export class CabinetController {
  constructor(private readonly s: CabinetsService) {}
  @Get() current() {
    return this.s.current();
  }
  @Put() @Can('cabinet.manage') @DocBody(updateCabinetSchema) update(
    @ZBody(updateCabinetSchema) b: z.infer<typeof updateCabinetSchema>,
  ) {
    return this.s.update(b);
  }
  @Get('logo') logo() {
    return this.s.logo();
  }
  @Put('logo')
  @HttpCode(204)
  @Can('cabinet.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 300 * 1024, files: 1 } }))
  setLogo(@UploadedFile() file?: { buffer: Buffer }) {
    if (!file) throw badRequest('LOGO_INVALIDE', 'Logo attendu : image PNG ou JPEG');
    return this.s.setLogo(file.buffer);
  }
  @Delete('logo') @HttpCode(204) @Can('cabinet.manage') removeLogo() {
    return this.s.setLogo();
  }
  @Get('members') members() {
    return this.s.members();
  }
  @Get('invitations') @Can('users.manage') invitations() {
    return this.s.invitations();
  }
  @Post('invitations') @HttpCode(204) @Can('users.manage') @DocBody(inviteSchema) invite(
    @ZBody(inviteSchema) b: z.infer<typeof inviteSchema>,
  ) {
    return this.s.invite(b.email, b.role);
  }
  @Patch('members/:id')
  @HttpCode(204)
  @Can('users.manage')
  @DocBody(updateMemberSchema)
  updateMember(@Id() id: string, @ZBody(updateMemberSchema) b: z.infer<typeof updateMemberSchema>) {
    return this.s.updateMember(id, b);
  }
  @Post('members/:id/reset-2fa') @HttpCode(204) @Can('users.manage') reset(@Id() id: string) {
    return this.s.reset2fa(id);
  }
}

@Module({
  controllers: [PlatformController, CabinetController],
  providers: [CabinetsService],
  exports: [CabinetsService],
})
export class CabinetsModule {}
