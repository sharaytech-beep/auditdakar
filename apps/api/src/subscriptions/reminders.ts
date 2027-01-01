import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DAY_MS, GRACE_DAYS, REMINDER_DAYS, subscriptionState } from '@audit/shared';
import { config } from '../core/config';
import { Db } from '../core/db';
import { Notices } from './notices';

const HOUR = 3600_000;

/** Rappels d'échéance : 7 jours avant, à l'échéance, puis au passage en lecture seule. */
@Injectable()
export class Reminders implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(
    private readonly db: Db,
    private readonly notices: Notices,
  ) {}

  onModuleInit() {
    if (config().NODE_ENV !== 'production' || config().DEMO_MODE) return;
    this.timer = setInterval(
      () => void this.run().catch((e: Error) => new Logger('Rappels').error(e.message)),
      HOUR,
    );
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async run(now = Date.now()) {
    const cabinets = await this.db.auth((tx) =>
      tx.cabinet.findMany({
        where: { status: 'ACTIF', suspended: false, planId: { not: null } },
      }),
    );
    for (const c of cabinets) {
      const { state, endsAt } = subscriptionState(c, now);
      if (!endsAt) continue;
      const soon = endsAt.getTime() - now < REMINDER_DAYS * DAY_MS;
      if (state !== 'RETARD' && state !== 'LECTURE_SEULE' && !soon) continue;
      const step = state === 'RETARD' || state === 'LECTURE_SEULE' ? state : 'BIENTOT';
      const key = `${step}:${endsAt.toISOString()}`;
      // Réservation d'abord : avec plusieurs serveurs, un seul envoie le rappel.
      const { count } = await this.db.auth(
        (tx) =>
          tx.cabinet.updateMany({
            where: { id: c.id, OR: [{ lastReminder: null }, { lastReminder: { not: key } }] },
            data: { lastReminder: key },
          }),
        { cabinetId: c.id },
      );
      if (!count) continue;
      const day = endsAt.toLocaleDateString('fr-FR', { timeZone: 'Africa/Dakar' });
      const [subject, text] = {
        BIENTOT: [
          'Votre abonnement arrive à échéance',
          `L'accès de ${c.name} est valable jusqu'au ${day}.`,
        ],
        RETARD: [
          'Votre abonnement est échu',
          `L'abonnement de ${c.name} est échu depuis le ${day}. Sans paiement sous ${GRACE_DAYS} jours, vos dossiers passeront en lecture seule.`,
        ],
        LECTURE_SEULE: [
          'Vos dossiers sont en lecture seule',
          `L'abonnement de ${c.name} est échu depuis le ${day}. Vos dossiers restent consultables et exportables, mais plus modifiables.`,
        ],
      }[step] as [string, string];
      await this.notices.toCabinet(
        c.id,
        subject,
        `${text}\n\nRégler l'abonnement : ${config().WEB_URL}/abonnement`,
      );
    }
  }
}
