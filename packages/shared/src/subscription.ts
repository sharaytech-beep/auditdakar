/** Parcours d'un cabinet inscrit : dossier, analyse, activation, puis abonnement. Partagé par l'API et l'interface. */
export const CABINET_STATUSES = ['DOSSIER', 'EN_ANALYSE', 'COMPLEMENT', 'ACTIF', 'REFUSE'] as const;
export type CabinetStatus = (typeof CABINET_STATUSES)[number];
export const CABINET_STATUS_LABELS: Record<CabinetStatus, string> = {
  DOSSIER: 'Dossier à compléter',
  EN_ANALYSE: 'À analyser',
  COMPLEMENT: 'Complément demandé',
  ACTIF: 'Actif',
  REFUSE: 'Refusé',
};
export const CABINET_DOCUMENT_KINDS = ['ORDRE', 'RCCM'] as const;
export type CabinetDocumentKind = (typeof CABINET_DOCUMENT_KINDS)[number];
export const CABINET_DOCUMENT_LABELS: Record<CabinetDocumentKind, string> = {
  ORDRE: "Attestation d'inscription à l'Ordre",
  RCCM: 'Extrait du registre du commerce (RCCM)',
};
export const PAYMENT_METHODS = ['VIREMENT', 'WAVE', 'ORANGE_MONEY'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  VIREMENT: 'Virement bancaire',
  WAVE: 'Wave',
  ORANGE_MONEY: 'Orange Money',
};

export const TRIAL_DAYS = 30;
/** Délai après l'échéance avant la lecture seule. */
export const GRACE_DAYS = 15;
export const REMINDER_DAYS = 7;
export const DAY_MS = 86_400_000;

/** LIBRE : sans formule (installation propre au cabinet, accord particulier), aucune limite. */
export type SubscriptionState = 'LIBRE' | 'ESSAI' | 'ACTIF' | 'RETARD' | 'LECTURE_SEULE';
type Moment = Date | string | null;
export interface SubscriptionDates {
  planId: string | null;
  trialEndsAt: Moment;
  paidUntil: Moment;
}
const time = (d: Moment) => (d ? new Date(d).getTime() : 0);

export function subscriptionState(
  c: SubscriptionDates,
  now = Date.now(),
): { state: SubscriptionState; endsAt: Date | null } {
  const end = Math.max(time(c.trialEndsAt), time(c.paidUntil));
  if (!c.planId || !end) return { state: 'LIBRE', endsAt: null };
  const endsAt = new Date(end);
  if (now > end + GRACE_DAYS * DAY_MS) return { state: 'LECTURE_SEULE', endsAt };
  if (now > end) return { state: 'RETARD', endsAt };
  return { state: time(c.paidUntil) === end ? 'ACTIF' : 'ESSAI', endsAt };
}

/** Ajoute des mois sans déborder : 31 janvier + 1 mois = fin février. */
export function addMonths(from: Date, months: number): Date {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

/** Prix d'une période ; null quand la formule est sur devis. */
export function periodPrice(
  plan: { monthlyPrice: bigint | null; yearlyPrice: bigint | null },
  months: 1 | 12,
): bigint | null {
  if (months === 1) return plan.monthlyPrice;
  return plan.yearlyPrice ?? (plan.monthlyPrice === null ? null : plan.monthlyPrice * 12n);
}
