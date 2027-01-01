'use client';
import {
  CABINET_DOCUMENT_LABELS,
  CABINET_STATUS_LABELS,
  COUNTRIES,
  formatAmount,
  PAYMENT_METHOD_LABELS,
  TRIAL_DAYS,
  type CabinetDocumentKind,
  type CabinetStatus,
} from '@audit/shared';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { PaymentBadge, SubscriptionBadge } from '@/components/subscription';
import {
  Badge,
  Button,
  Card,
  Empty,
  Form,
  notify,
  orNull,
  PageTitle,
  ReasonDialog,
  State,
  useAction,
} from '@/components/ui';
import { date, dateTime, openLink, post, put, useApi } from '@/lib/api';
import type { PaymentRow, Plan, Subscription } from '@/lib/types';
import { STATUS_TONES } from '../status';

interface Detail {
  id: string;
  name: string;
  orderNumber: string | null;
  country: string;
  address: string | null;
  taxId: string | null;
  tradeRegister: string | null;
  phone: string | null;
  signatoryName: string | null;
  status: CabinetStatus;
  suspended: boolean;
  submittedAt: string | null;
  planId: string | null;
  paidUntil: string | null;
  plan: Plan | null;
  subscription: Subscription;
  admins: { fullName: string; email: string }[];
  documents: { id: string; kind: CabinetDocumentKind; name: string }[];
  payments: PaymentRow[];
  history: { id: string; at: string; after: { decision: CabinetStatus; message: string | null } }[];
}
type Ask = { decision: 'COMPLEMENT' | 'REFUSER' } | { payment: string };

export default function CabinetPage() {
  const { id } = useParams<{ id: string }>();
  const { data: c, error, reload } = useApi<Detail>(`/platform/cabinets/${id}`);
  const { data: plans } = useApi<Plan[]>('/platform/plans');
  const [ask, setAsk] = useState<Ask>();
  const { busy, run } = useAction();
  const decide = (body: object) => post(`/platform/cabinets/${id}/decision`, body);
  const act = (fn: () => Promise<unknown>, done: string) =>
    void run(async () => {
      await fn();
      await reload();
    }, done);
  const review = c?.status === 'EN_ANALYSE';
  return (
    <State data={c && plans} error={error}>
      {c && plans && (
        <>
          <Link
            href="/plateforme"
            className="mb-3 inline-flex items-center gap-1.5 text-gris hover:text-canard"
          >
            <ArrowLeft size={14} aria-hidden /> Tous les cabinets
          </Link>
          <PageTitle
            title={c.name}
            subtitle={
              <span className="flex flex-wrap items-center gap-2">
                <Badge tone={STATUS_TONES[c.status]}>{CABINET_STATUS_LABELS[c.status]}</Badge>
                {c.suspended && <Badge tone="alerte">Suspendu</Badge>}
                {c.submittedAt && `Dossier envoyé le ${dateTime(c.submittedAt)}`}
              </span>
            }
          >
            {review && (
              <>
                <Button kind="danger" onClick={() => setAsk({ decision: 'REFUSER' })}>
                  Refuser
                </Button>
                <Button kind="trait" onClick={() => setAsk({ decision: 'COMPLEMENT' })}>
                  Demander un complément
                </Button>
              </>
            )}
            {(review || c.status === 'REFUSE') && (
              <button
                type="button"
                disabled={busy}
                onClick={() => act(() => decide({ decision: 'ACTIVER' }), 'Cabinet activé')}
                className="bouton-moutarde effet min-h-9 px-4 disabled:opacity-50"
              >
                Activer le cabinet
              </button>
            )}
            {c.status === 'ACTIF' && (
              <Button
                kind={c.suspended ? 'plein' : 'danger'}
                disabled={busy}
                onClick={() =>
                  act(
                    () =>
                      put(`/platform/cabinets/${id}/${c.suspended ? 'activation' : 'suspension'}`),
                    c.suspended ? 'Cabinet réactivé' : 'Cabinet suspendu',
                  )
                }
              >
                {c.suspended ? 'Réactiver' : 'Suspendre'}
              </Button>
            )}
          </PageTitle>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Card title="Dossier du cabinet">
              <dl>
                {[
                  ["Numéro à l'Ordre", c.orderNumber],
                  ['Pays', COUNTRIES[c.country] ?? c.country],
                  ['Numéro fiscal (NINEA)', c.taxId],
                  ['Registre du commerce (RCCM)', c.tradeRegister],
                  ['Adresse', c.address],
                  ['Téléphone', c.phone],
                  ['Associé signataire', c.signatoryName],
                  [
                    'Administrateur',
                    c.admins.map((a) => `${a.fullName}, ${a.email}`).join(' ; ') || null,
                  ],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="grid grid-cols-[10rem_1fr] gap-3 border-b border-trait py-2 last:border-0"
                  >
                    <dt className="text-gris">{label}</dt>
                    <dd className="font-medium break-words">{value ?? 'Non renseigné'}</dd>
                  </div>
                ))}
              </dl>
            </Card>
            <div className="space-y-4">
              <Card title="Pièces jointes">
                {c.documents.length ? (
                  <ul className="-my-2">
                    {c.documents.map((d) => (
                      <li
                        key={d.id}
                        className="flex items-center justify-between gap-3 border-b border-trait py-2 last:border-0"
                      >
                        <span className="min-w-0">
                          <span className="block font-medium">
                            {CABINET_DOCUMENT_LABELS[d.kind]}
                          </span>
                          <span className="block truncate text-xs text-gris">{d.name}</span>
                        </span>
                        <Button
                          kind="trait"
                          aria-label={`Ouvrir : ${CABINET_DOCUMENT_LABELS[d.kind]}`}
                          onClick={() =>
                            void run(() =>
                              openLink(`/platform/cabinets/${id}/documents/${d.id}/link`, true),
                            )
                          }
                        >
                          Ouvrir
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-gris">Aucune pièce jointe.</p>
                )}
              </Card>
              {!!c.history.length && (
                <Card title="Décisions">
                  <ul className="space-y-2">
                    {c.history.map((h) => (
                      <li key={h.id}>
                        <span className="text-gris">{dateTime(h.at)} : </span>
                        <span className="font-medium">
                          {CABINET_STATUS_LABELS[h.after.decision]}
                        </span>
                        {h.after.message && <span className="block">{h.after.message}</span>}
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>
            <Card title="Abonnement">
              <p className="mb-4 flex flex-wrap items-center gap-2">
                {c.status === 'ACTIF' ? (
                  <SubscriptionBadge state={c.subscription.state} />
                ) : (
                  <span className="text-gris">
                    L&apos;essai de {TRIAL_DAYS} jours commencera à l&apos;activation.
                  </span>
                )}
                {c.subscription.endsAt && <span>Échéance : {date(c.subscription.endsAt)}</span>}
              </p>
              <Form
                key={`${c.planId}-${c.paidUntil}`}
                submit="Enregistrer"
                initial={{ planId: c.planId ?? '', paidUntil: c.paidUntil?.slice(0, 10) ?? '' }}
                fields={[
                  {
                    name: 'planId',
                    label: 'Formule',
                    type: 'select',
                    half: true,
                    options: plans.map((p) => [p.id, p.name]),
                    hint: 'Aucune formule : sans limite ni échéance.',
                  },
                  { name: 'paidUntil', label: "Payé jusqu'au", type: 'date', half: true },
                ]}
                onSubmit={async (v) => {
                  await put(`/platform/cabinets/${id}/subscription`, {
                    planId: orNull(v.planId),
                    paidUntil: orNull(v.paidUntil),
                  });
                  notify('Abonnement enregistré');
                  await reload();
                }}
              />
            </Card>
            <Card title="Paiements" flush>
              {c.payments.length ? (
                <table className="tableau">
                  <tbody>
                    {c.payments.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <span className="font-medium">{formatAmount(p.amount)} FCFA</span>
                          <span className="block text-xs text-gris">
                            {p.plan.name}, {p.months} mois, {date(p.createdAt)}
                          </span>
                        </td>
                        <td>
                          {PAYMENT_METHOD_LABELS[p.method]}
                          <span className="block text-xs text-gris">{p.reference}</span>
                        </td>
                        <td className="n">
                          {p.status === 'DECLARE' ? (
                            <span className="flex justify-end gap-3">
                              <Button
                                kind="lien"
                                disabled={busy}
                                onClick={() =>
                                  act(
                                    () =>
                                      post(`/platform/payments/${p.id}/decision`, { accept: true }),
                                    'Paiement confirmé',
                                  )
                                }
                              >
                                Confirmer
                              </Button>
                              <Button kind="lien" onClick={() => setAsk({ payment: p.id })}>
                                Refuser
                              </Button>
                            </span>
                          ) : (
                            <PaymentBadge status={p.status} />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <Empty>Aucun paiement.</Empty>
              )}
            </Card>
          </div>
          {ask && (
            <ReasonDialog
              title={
                'payment' in ask
                  ? 'Refuser ce paiement'
                  : ask.decision === 'REFUSER'
                    ? 'Refuser ce cabinet'
                    : 'Demander un complément'
              }
              submit="Envoyer"
              hint="Ce message est envoyé au cabinet par e-mail et conservé."
              onClose={() => setAsk(undefined)}
              onSubmit={async (reason) => {
                if ('payment' in ask)
                  await post(`/platform/payments/${ask.payment}/decision`, {
                    accept: false,
                    reason,
                  });
                else await decide({ decision: ask.decision, message: reason });
                setAsk(undefined);
                notify('Message envoyé');
                await reload();
              }}
            />
          )}
        </>
      )}
    </State>
  );
}
