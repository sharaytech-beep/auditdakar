'use client';
import { can, GRACE_DAYS, REMINDER_DAYS, DAY_MS, type SubscriptionState } from '@audit/shared';
import { CalendarClock } from 'lucide-react';
import Link from 'next/link';
import { date } from '@/lib/api';
import type { Me, PaymentRow, Subscription } from '@/lib/types';
import { Badge } from './ui';

const STATES: Record<SubscriptionState, [string, 'canard' | 'moutarde' | 'alerte' | 'gris']> = {
  LIBRE: ['Sans échéance', 'gris'],
  ESSAI: ['Essai gratuit', 'moutarde'],
  ACTIF: ['À jour', 'canard'],
  RETARD: ['Échu', 'alerte'],
  LECTURE_SEULE: ['Lecture seule', 'alerte'],
};
export const SubscriptionBadge = ({ state }: { state: SubscriptionState }) => (
  <Badge tone={STATES[state][1]}>{STATES[state][0]}</Badge>
);
const PAYMENTS: Record<PaymentRow['status'], [string, 'canard' | 'moutarde' | 'alerte']> = {
  DECLARE: ['À confirmer', 'moutarde'],
  CONFIRME: ['Confirmé', 'canard'],
  REJETE: ['Refusé', 'alerte'],
};
export const PaymentBadge = ({ status }: { status: PaymentRow['status'] }) => (
  <Badge tone={PAYMENTS[status][1]}>{PAYMENTS[status][0]}</Badge>
);

const message = ({ state, endsAt }: Subscription) => {
  const end = date(endsAt);
  if (state === 'LECTURE_SEULE')
    return `Abonnement échu depuis le ${end} : vos dossiers restent consultables et exportables, mais plus modifiables.`;
  if (state === 'RETARD')
    return `Abonnement échu depuis le ${end}. Sans paiement, vos dossiers passeront en lecture seule ${GRACE_DAYS} jours après cette date.`;
  return `Votre ${state === 'ESSAI' ? 'essai gratuit' : 'abonnement'} se termine le ${end}.`;
};
/** Rappel en haut de chaque écran quand l'échéance approche ou qu'elle est passée. */
export function SubscriptionNotice({ me }: { me: Me }) {
  const s = me.subscription;
  if (!s?.endsAt || me.cabinetStatus !== 'ACTIF') return null;
  const late = s.state === 'RETARD' || s.state === 'LECTURE_SEULE';
  const admin = can(me.role, 'cabinet.manage', me.admin);
  const soon = new Date(s.endsAt).getTime() - Date.now() < REMINDER_DAYS * DAY_MS;
  if (!late && !(admin && soon)) return null;
  return (
    <div
      role="status"
      className={`mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-4 py-2.5 ${late ? 'border-alerte/40 bg-white text-alerte' : 'border-moutarde bg-moutarde-clair'}`}
    >
      <CalendarClock size={18} aria-hidden className="flex-none" />
      <span className="min-w-0 flex-1">{message(s)}</span>
      {admin ? (
        <Link href="/abonnement" className="font-semibold text-canard hover:underline">
          Voir l&apos;abonnement
        </Link>
      ) : (
        <span className="text-gris">Prévenez votre administrateur.</span>
      )}
    </div>
  );
}
