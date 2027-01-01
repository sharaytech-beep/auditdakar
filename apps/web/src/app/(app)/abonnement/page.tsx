'use client';
import { formatAmount, PAYMENT_METHOD_LABELS, periodPrice } from '@audit/shared';
import { PaymentBadge, SubscriptionBadge } from '@/components/subscription';
import { Card, Empty, Form, notify, PageTitle, State } from '@/components/ui';
import { date, post, useApi } from '@/lib/api';
import { whatsappLink } from '@/lib/help';
import type { PaymentRow, Plan, Subscription } from '@/lib/types';

const big = (s: string | null) => (s === null ? null : BigInt(s));
/** Une ligne par formule et par période : le montant à payer se lit avant de choisir. */
const offers = (plans: Plan[]) =>
  plans.flatMap((p) =>
    ([1, 12] as const).flatMap((months): [string, string][] => {
      const price = periodPrice(
        { monthlyPrice: big(p.monthlyPrice), yearlyPrice: big(p.yearlyPrice) },
        months,
      );
      return price === null
        ? []
        : [[`${p.id}:${months}`, `${p.name}, ${months} mois : ${formatAmount(price)} FCFA`]];
    }),
  );
const Gauge = ({ label, used, max }: { label: string; used: number; max: number | null }) => (
  <div>
    <p className="flex justify-between gap-3">
      <span className="text-gris">{label}</span>
      <span className="font-semibold tabular-nums">
        {used} {max ? `sur ${max}` : '(illimité)'}
      </span>
    </p>
    {max && (
      <span className="mt-1.5 block h-1.5 overflow-hidden rounded bg-trait">
        <span
          className={`jauge block h-full rounded ${used >= max ? 'bg-moutarde' : 'bg-canard'}`}
          style={{ width: `${Math.min(100, (used * 100) / max)}%` }}
        />
      </span>
    )}
  </div>
);

export default function SubscriptionPage() {
  const { data, error, reload } = useApi<
    Subscription & {
      plan: Plan | null;
      usage: { users: number; missions: number };
      payments: PaymentRow[];
      paymentInstructions: string;
    }
  >('/subscription');
  const { data: plans } = useApi<Plan[]>('/plans');
  const choices = offers(plans ?? []);
  const pending = data?.payments.some((p) => p.status === 'DECLARE');
  return (
    <>
      <PageTitle title="Abonnement" />
      <State data={data && plans} error={error}>
        {data && (
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Card title={data.plan ? `Formule ${data.plan.name}` : 'Accord particulier'}>
              <p className="mb-4 flex flex-wrap items-center gap-2">
                <SubscriptionBadge state={data.state} />
                {data.endsAt && <span>Échéance : {date(data.endsAt)}</span>}
              </p>
              <div className="space-y-4">
                <Gauge
                  label="Collaborateurs et invitations en cours"
                  used={data.usage.users}
                  max={data.plan?.maxUsers ?? null}
                />
                <Gauge
                  label="Missions ouvertes cette année"
                  used={data.usage.missions}
                  max={data.plan?.maxMissions ?? null}
                />
              </div>
            </Card>
            <Card title="Payer ou changer de formule">
              {pending ? (
                <p>
                  Votre paiement est déclaré. Nous vous envoyons un e-mail dès que nous l&apos;avons
                  reçu.
                </p>
              ) : choices.length ? (
                <>
                  {data.paymentInstructions && (
                    <p className="mb-4 rounded-lg bg-canard-clair px-3 py-2 whitespace-pre-line">
                      {data.paymentInstructions}
                    </p>
                  )}
                  <Form
                    submit="Déclarer mon paiement"
                    fields={[
                      {
                        name: 'offer',
                        label: 'Formule et durée',
                        type: 'select',
                        required: true,
                        options: choices,
                      },
                      {
                        name: 'method',
                        label: 'Moyen de paiement',
                        type: 'select',
                        required: true,
                        half: true,
                        options: Object.entries(PAYMENT_METHOD_LABELS),
                      },
                      {
                        name: 'reference',
                        label: 'Référence du paiement',
                        required: true,
                        half: true,
                        max: 120,
                      },
                    ]}
                    onSubmit={async (v) => {
                      const [planId, months] = String(v.offer).split(':');
                      await post('/subscription/payments', {
                        planId,
                        months: Number(months),
                        method: v.method,
                        reference: v.reference,
                      });
                      notify('Paiement déclaré');
                      await reload();
                    }}
                  />
                  <p className="mt-3 text-xs text-gris">
                    Payez d&apos;abord, puis saisissez la référence. La période payée s&apos;ajoute
                    à celle en cours.
                  </p>
                </>
              ) : (
                <p>
                  Nos tarifs sont sur demande.{' '}
                  <a
                    href={whatsappLink(
                      'Bonjour, je souhaite connaître le tarif de mon abonnement.',
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-canard hover:underline"
                  >
                    Écrire sur WhatsApp
                  </a>
                </p>
              )}
            </Card>
            <div className="lg:col-span-2">
              <Card title="Paiements" flush>
                {data.payments.length ? (
                  <table className="tableau">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Formule</th>
                        <th className="n">Montant FCFA</th>
                        <th>Moyen et référence</th>
                        <th>État</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.payments.map((p) => (
                        <tr key={p.id}>
                          <td>{date(p.createdAt)}</td>
                          <td>
                            {p.plan.name}, {p.months} mois
                          </td>
                          <td className="n">{formatAmount(p.amount)}</td>
                          <td>
                            {PAYMENT_METHOD_LABELS[p.method]}
                            <span className="block text-xs text-gris">{p.reference}</span>
                          </td>
                          <td>
                            <PaymentBadge status={p.status} />
                            <span className="block text-xs text-gris">
                              {p.reason ?? (p.paidUntil ? `Jusqu'au ${date(p.paidUntil)}` : '')}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <Empty>Aucun paiement pour le moment.</Empty>
                )}
              </Card>
            </div>
          </div>
        )}
      </State>
    </>
  );
}
