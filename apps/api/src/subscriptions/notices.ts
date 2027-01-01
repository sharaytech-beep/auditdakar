import { Injectable, Logger } from '@nestjs/common';
import { Db } from '../core/db';
import { Mailer } from '../core/mail';

/** E-mails entre la plateforme et les administrateurs d'un cabinet. Un envoi raté ne bloque jamais l'action en cours. */
@Injectable()
export class Notices {
  private readonly log = new Logger('E-mail');
  constructor(
    private readonly db: Db,
    private readonly mail: Mailer,
  ) {}

  admins(cabinetId: string) {
    return this.db.auth(async (tx) =>
      (
        await tx.cabinetMember.findMany({
          where: { cabinetId, active: true, OR: [{ role: 'ADMIN_CABINET' }, { admin: true }] },
          include: { user: true },
        })
      ).map((m) => ({ fullName: m.user.fullName, email: m.user.email })),
    );
  }
  async toCabinet(cabinetId: string, subject: string, text: string) {
    await this.send(await this.admins(cabinetId), subject, text);
  }
  async toPlatform(subject: string, text: string) {
    const admins = await this.db.auth((tx) =>
      tx.user.findMany({ where: { isPlatformAdmin: true, active: true } }),
    );
    await this.send(admins, subject, text);
  }
  private async send(people: { email: string }[], subject: string, text: string) {
    for (const { email } of people)
      await this.mail
        .send(email, subject, text)
        .catch((e: Error) => this.log.error(`« ${subject} » non envoyé : ${e.message}`));
  }
}
