import { Injectable, NotFoundException } from '@nestjs/common';
import {
  addMonths,
  DAY_MS,
  periodPrice,
  subscriptionState,
  TRIAL_DAYS,
  type cabinetSubscriptionSchema,
  type paymentDecisionSchema,
  type paymentSchema,
  type planSchema,
  type platformSettingsSchema,
  type registrationDecisionSchema,
} from '@audit/shared';
import type { z } from 'zod';
import { config } from '../core/config';
import { actor } from '../core/context';
import { auditEvent, Db } from '../core/db';
import { badRequest, conflict } from '../core/http';
import { Storage } from '../core/storage';
import { Notices } from './notices';
import { usage } from './quota';

const formatDate = (d: Date) => d.toLocaleDateString('fr-FR', { timeZone: 'Africa/Dakar' });
const price = (s: string | null) => (s === null ? null : BigInt(s));

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly db: Db,
    private readonly storage: Storage,
    private readonly notices: Notices,
  ) {}

  // --- Formules
  plans(all = false) {
    return this.db.auth((tx) =>
      tx.plan.findMany({ where: all ? {} : { published: true }, orderBy: { position: 'asc' } }),
    );
  }
  savePlan(id: string, b: z.infer<typeof planSchema>) {
    return this.db.platform((tx) =>
      tx.plan.update({
        where: { id },
        data: { ...b, monthlyPrice: price(b.monthlyPrice), yearlyPrice: price(b.yearlyPrice) },
      }),
    );
  }
  settings() {
    return this.db.platform((tx) => tx.platformSettings.findUniqueOrThrow({ where: { id: 1 } }));
  }
  async saveSettings(data: z.infer<typeof platformSettingsSchema>) {
    await this.db.platform((tx) => tx.platformSettings.update({ where: { id: 1 }, data }));
  }

  // --- Cabinet courant
  async current() {
    const { cabinet, ...rest } = await this.db.tenant(async (tx) => ({
      cabinet: await tx.cabinet.findUniqueOrThrow({
        where: { id: actor().cabinetId },
        include: { plan: true },
      }),
      usage: await usage(tx),
      payments: await tx.payment.findMany({
        include: { plan: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      paymentInstructions:
        (await tx.platformSettings.findUnique({ where: { id: 1 } }))?.paymentInstructions ?? '',
    }));
    return { ...subscriptionState(cabinet), plan: cabinet.plan, ...rest };
  }
  async declare(b: z.infer<typeof paymentSchema>) {
    const { cabinetId, userId } = actor();
    const { cabinet, plan, amount } = await this.db.tenant(async (tx) => {
      const plan = await tx.plan.findFirst({ where: { id: b.planId, published: true } });
      const amount = plan && periodPrice(plan, b.months);
      if (!plan || amount === null)
        throw badRequest('SUR_DEVIS', 'Cette formule est sur devis : contactez-nous');
      if (await tx.payment.count({ where: { status: 'DECLARE' } }))
        throw conflict('PAIEMENT_EN_COURS', 'Un paiement attend déjà notre confirmation');
      await tx.payment.create({ data: { ...b, cabinetId, amount, declaredBy: userId } });
      const cabinet = await tx.cabinet.findUniqueOrThrow({ where: { id: cabinetId } });
      return { cabinet, plan, amount };
    });
    await this.notices.toPlatform(
      `Paiement à confirmer : ${cabinet.name}`,
      `${cabinet.name} déclare un paiement de ${amount.toLocaleString('fr-FR')} FCFA (formule ${plan.name}, ${b.months} mois).\nRéférence : ${b.reference}\n\nConfirmez sa réception : ${config().WEB_URL}/plateforme`,
    );
  }

  // --- Plateforme
  async detail(id: string) {
    const data = await this.db.platform(async (tx) => {
      const c = await tx.cabinet.findUnique({
        where: { id },
        include: {
          plan: true,
          documents: true,
          payments: {
            include: { plan: { select: { name: true } } },
            orderBy: { createdAt: 'desc' },
          },
        },
      });
      if (!c) throw new NotFoundException();
      const history = await tx.auditLog.findMany({
        where: { action: 'cabinet.decision', objectId: id },
        orderBy: { seq: 'desc' },
        select: { id: true, at: true, after: true },
      });
      return { ...c, history };
    });
    return {
      ...data,
      documents: data.documents.map(({ id, kind, name, size }) => ({ id, kind, name, size })),
      subscription: subscriptionState(data),
      admins: await this.notices.admins(id),
    };
  }
  async documentLink(cabinetId: string, id: string) {
    const d = await this.db.platform(async (tx) => {
      const d = await tx.cabinetDocument.findFirst({ where: { id, cabinetId } });
      if (!d) throw new NotFoundException();
      await auditEvent(
        tx,
        'cabinet.piece_consultee',
        { type: 'cabinets', id: cabinetId },
        { piece: d.kind, nom: d.name },
      );
      return d;
    });
    return { url: await this.storage.downloadUrl(d.objectKey, d.name, d.mimeType, true) };
  }
  async decide(id: string, { decision, message }: z.infer<typeof registrationDecisionSchema>) {
    const now = new Date();
    const status = { ACTIVER: 'ACTIF', COMPLEMENT: 'COMPLEMENT', REFUSER: 'REFUSE' }[decision];
    const details = { decision: status, message: message || null };
    const c = await this.db.platform(async (tx) => {
      // Un refus peut être revu : le cabinet refusé reste activable, sans refaire son dossier.
      const { count } = await tx.cabinet.updateMany({
        where: {
          id,
          status: { in: decision === 'ACTIVER' ? ['EN_ANALYSE', 'REFUSE'] : ['EN_ANALYSE'] },
        },
        data: {
          status,
          decidedAt: now,
          reviewMessage: message || null,
          ...(status === 'ACTIF'
            ? { trialEndsAt: new Date(now.getTime() + TRIAL_DAYS * DAY_MS) }
            : {}),
        },
      });
      if (!count) throw conflict('DECISION', "Ce dossier n'attend pas de décision");
      await auditEvent(tx, 'cabinet.decision', { type: 'cabinets', id }, details);
      return tx.cabinet.findUniqueOrThrow({ where: { id } });
    });
    // Même trace dans la piste d'audit du cabinet, qui a sa propre chaîne.
    await this.db.auth(
      (tx) => auditEvent(tx, 'cabinet.decision', { type: 'cabinets', id }, details),
      { cabinetId: id },
    );
    const url = config().WEB_URL;
    const note = message ? `\n\nMessage de notre équipe :\n${message}` : '';
    const [subject, text] = {
      ACTIVER: [
        'Votre cabinet est activé',
        `Le compte de ${c.name} est actif. Votre essai gratuit court jusqu'au ${c.trialEndsAt ? formatDate(c.trialEndsAt) : ''}.${note}\n\nOuvrir la plateforme : ${url}/connexion`,
      ],
      COMPLEMENT: [
        "Complément demandé pour votre dossier d'inscription",
        `Nous avons besoin d'un complément pour activer ${c.name}.${note}\n\nCompléter le dossier : ${url}/connexion`,
      ],
      REFUSER: [
        "Votre demande d'inscription",
        `Nous ne pouvons pas activer le compte de ${c.name}.${note}`,
      ],
    }[decision] as [string, string];
    await this.notices.toCabinet(id, subject, text);
  }
  async setSubscription(id: string, b: z.infer<typeof cabinetSubscriptionSchema>) {
    await this.db.platform((tx) =>
      tx.cabinet.update({
        where: { id },
        data: {
          planId: b.planId,
          // Jour inclus : l'échéance tombe à la fin de la journée.
          paidUntil: b.paidUntil ? new Date(`${b.paidUntil}T23:59:59Z`) : null,
        },
      }),
    );
  }
  async decidePayment(id: string, { accept, reason }: z.infer<typeof paymentDecisionSchema>) {
    const now = new Date();
    const p = await this.db.platform(async (tx) => {
      const { count } = await tx.payment.updateMany({
        where: { id, status: 'DECLARE' },
        data: { status: accept ? 'CONFIRME' : 'REJETE', reason: reason || null, decidedAt: now },
      });
      if (!count) throw conflict('DECISION', 'Ce paiement est déjà traité');
      const p = await tx.payment.findUniqueOrThrow({
        where: { id },
        include: { plan: true, cabinet: true },
      });
      if (!accept) return p;
      // La période payée s'ajoute à celle en cours, essai compris : payer tôt ne fait rien perdre.
      const from = Math.max(
        now.getTime(),
        p.cabinet.paidUntil?.getTime() ?? 0,
        p.cabinet.trialEndsAt?.getTime() ?? 0,
      );
      const paidUntil = addMonths(new Date(from), p.months);
      await tx.cabinet.update({
        where: { id: p.cabinetId },
        data: { paidUntil, planId: p.planId },
      });
      await tx.payment.update({ where: { id }, data: { paidUntil } });
      return { ...p, paidUntil };
    });
    await this.notices.toCabinet(
      p.cabinetId,
      accept ? 'Paiement reçu' : 'Paiement non confirmé',
      accept
        ? `Nous avons bien reçu votre paiement. Votre abonnement ${p.plan.name} est valable jusqu'au ${formatDate(p.paidUntil!)}.`
        : `Nous n'avons pas pu confirmer votre paiement (référence : ${p.reference}).\n\nMotif : ${reason}\n\nVous pouvez le déclarer de nouveau : ${config().WEB_URL}/abonnement`,
    );
  }
}
