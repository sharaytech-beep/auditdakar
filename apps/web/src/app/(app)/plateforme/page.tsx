'use client';
import { CABINET_STATUS_LABELS, COUNTRIES, type CabinetStatus } from '@audit/shared';
import Link from 'next/link';
import { useState } from 'react';
import { SubscriptionBadge } from '@/components/subscription';
import {
  Badge,
  Button,
  Card,
  Dialog,
  Empty,
  Form,
  notify,
  orNull,
  PageTitle,
  State,
} from '@/components/ui';
import { date, post, useApi } from '@/lib/api';
import type { Subscription } from '@/lib/types';
import { STATUS_TONES } from './status';

interface Row {
  id: string;
  name: string;
  orderNumber: string | null;
  country: string;
  suspended: boolean;
  status: CabinetStatus;
  members: number;
  createdAt: string;
  plan: string | null;
  subscription: Subscription;
  pendingPayments: number;
}
const waits = (c: Row) => c.status === 'EN_ANALYSE' || c.pendingPayments > 0;

export default function PlatformPage() {
  const { data, error, reload } = useApi<Row[]>('/platform/cabinets');
  const [creating, setCreating] = useState(false);
  // Ce qui attend une décision passe devant.
  const rows = data?.toSorted((a, b) => Number(waits(b)) - Number(waits(a)));
  const todo = data?.filter(waits).length;
  return (
    <>
      <PageTitle
        title="Cabinets inscrits"
        subtitle={
          todo
            ? `${todo} ${todo > 1 ? 'cabinets attendent' : 'cabinet attend'} votre décision`
            : "Aucune décision en attente. Vous n'avez pas accès aux dossiers d'audit."
        }
      >
        <Button onClick={() => setCreating(true)}>Nouveau cabinet</Button>
      </PageTitle>
      <State data={data} error={error}>
        <Card flush>
          {data?.length ? (
            <table className="tableau">
              <thead>
                <tr>
                  <th>Cabinet</th>
                  <th>Pays</th>
                  <th>Inscrit le</th>
                  <th>Dossier</th>
                  <th>Abonnement</th>
                  <th className="n">Utilisateurs</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows?.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <span className="font-medium">{c.name}</span>
                      <span className="block text-xs text-gris">{c.orderNumber}</span>
                    </td>
                    <td>{COUNTRIES[c.country] ?? c.country}</td>
                    <td>{date(c.createdAt)}</td>
                    <td>
                      <Badge tone={c.suspended ? 'alerte' : STATUS_TONES[c.status]}>
                        {c.suspended ? 'Suspendu' : CABINET_STATUS_LABELS[c.status]}
                      </Badge>
                    </td>
                    <td>
                      {c.status === 'ACTIF' && (
                        <>
                          <span className="mr-2">{c.plan ?? 'Accord particulier'}</span>
                          <SubscriptionBadge state={c.subscription.state} />
                          <span className="block text-xs text-gris">
                            {c.pendingPayments
                              ? 'Paiement à confirmer'
                              : c.subscription.endsAt &&
                                `Échéance : ${date(c.subscription.endsAt)}`}
                          </span>
                        </>
                      )}
                    </td>
                    <td className="n">{c.members}</td>
                    <td className="n">
                      <Link
                        href={`/plateforme/${c.id}`}
                        aria-label={`Ouvrir ${c.name}`}
                        className="font-medium text-canard hover:underline"
                      >
                        {c.status === 'EN_ANALYSE' ? 'Analyser' : 'Ouvrir'}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>Aucun cabinet.</Empty>
          )}
        </Card>
      </State>
      {creating && (
        <Dialog title="Nouveau cabinet" onClose={() => setCreating(false)}>
          <Form
            submit="Créer et inviter"
            onCancel={() => setCreating(false)}
            initial={{ country: 'SN' }}
            fields={[
              { name: 'name', label: 'Raison sociale', required: true, max: 160 },
              { name: 'orderNumber', label: "Numéro d'inscription à l'Ordre", half: true, max: 60 },
              {
                name: 'country',
                label: 'Pays',
                type: 'select',
                required: true,
                half: true,
                options: Object.entries(COUNTRIES),
              },
              { name: 'address', label: 'Adresse', max: 300 },
              {
                name: 'adminEmail',
                label: "E-mail de l'administrateur du cabinet",
                type: 'email',
                required: true,
                hint: 'Il recevra une invitation valable 72 heures.',
              },
            ]}
            onSubmit={async (v) => {
              await post('/platform/cabinets', {
                ...v,
                orderNumber: orNull(v.orderNumber),
                address: orNull(v.address),
              });
              setCreating(false);
              notify('Cabinet créé, invitation envoyée');
              await reload();
            }}
          />
        </Dialog>
      )}
    </>
  );
}
