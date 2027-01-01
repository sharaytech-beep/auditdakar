'use client';
import { formatAmount } from '@audit/shared';
import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Dialog,
  Form,
  notify,
  orNull,
  PageTitle,
  State,
} from '@/components/ui';
import { put, useApi } from '@/lib/api';
import type { Plan } from '@/lib/types';

const count = (v: string | boolean | undefined) => (v ? Number(v) : null);
export default function PlansPage() {
  const { data: plans, error, reload } = useApi<Plan[]>('/platform/plans');
  const settings = useApi<{ paymentInstructions: string }>('/platform/settings');
  const [plan, setPlan] = useState<Plan>();
  return (
    <>
      <PageTitle
        title="Formules et paiement"
        subtitle="Les changements s'affichent aussitôt sur la page d'accueil"
      />
      <div className="space-y-4">
        <State data={plans} error={error}>
          <Card title="Formules" flush>
            <table className="tableau">
              <thead>
                <tr>
                  <th>Formule</th>
                  <th className="n">Par mois, FCFA</th>
                  <th className="n">Par an, FCFA</th>
                  <th className="n">Collaborateurs</th>
                  <th className="n">Missions par an</th>
                  <th>État</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {plans?.map((p) => (
                  <tr key={p.id}>
                    <td className="font-medium">{p.name}</td>
                    <td className="n">
                      {p.monthlyPrice ? formatAmount(p.monthlyPrice) : 'Sur demande'}
                    </td>
                    <td className="n">
                      {p.yearlyPrice ? formatAmount(p.yearlyPrice) : 'Sur demande'}
                    </td>
                    <td className="n">{p.maxUsers ?? 'Illimité'}</td>
                    <td className="n">{p.maxMissions ?? 'Illimité'}</td>
                    <td>
                      <Badge tone={p.published ? 'canard' : 'gris'}>
                        {p.published ? 'Proposée' : 'Masquée'}
                      </Badge>
                    </td>
                    <td className="n">
                      <Button
                        kind="lien"
                        aria-label={`Modifier ${p.name}`}
                        onClick={() => setPlan(p)}
                      >
                        Modifier
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </State>
        {settings.data && (
          <Card title="Comment payer">
            <Form
              submit="Enregistrer"
              initial={{ paymentInstructions: settings.data.paymentInstructions }}
              fields={[
                {
                  name: 'paymentInstructions',
                  label: 'Consignes montrées aux cabinets',
                  type: 'textarea',
                  max: 2000,
                  hint: 'Par exemple : numéro Wave, numéro Orange Money, coordonnées bancaires.',
                },
              ]}
              onSubmit={async (v) => {
                await put('/platform/settings', v);
                notify('Consignes enregistrées');
              }}
            />
          </Card>
        )}
      </div>
      {plan && (
        <Dialog title={`Formule ${plan.name}`} onClose={() => setPlan(undefined)}>
          <Form
            submit="Enregistrer"
            onCancel={() => setPlan(undefined)}
            initial={{
              name: plan.name,
              description: plan.description,
              monthlyPrice: plan.monthlyPrice ?? '',
              yearlyPrice: plan.yearlyPrice ?? '',
              maxUsers: String(plan.maxUsers ?? ''),
              maxMissions: String(plan.maxMissions ?? ''),
              onPremise: plan.onPremise,
              published: plan.published,
            }}
            fields={[
              { name: 'name', label: 'Nom', required: true, max: 60 },
              { name: 'description', label: 'Description', type: 'textarea', rows: 2, max: 300 },
              {
                name: 'monthlyPrice',
                label: 'Prix par mois (FCFA)',
                type: 'amount',
                half: true,
                hint: 'Vide : sur demande',
              },
              {
                name: 'yearlyPrice',
                label: 'Prix par an (FCFA)',
                type: 'amount',
                half: true,
                hint: 'Vide : 12 fois le prix par mois',
              },
              {
                name: 'maxUsers',
                label: 'Collaborateurs',
                type: 'number',
                half: true,
                hint: 'Vide : illimité',
              },
              {
                name: 'maxMissions',
                label: 'Missions par an',
                type: 'number',
                half: true,
                hint: 'Vide : illimité',
              },
              { name: 'onPremise', label: 'Installation possible sur site', type: 'checkbox' },
              { name: 'published', label: "Proposée sur la page d'accueil", type: 'checkbox' },
            ]}
            onSubmit={async (v) => {
              await put(`/platform/plans/${plan.id}`, {
                ...v,
                monthlyPrice: orNull(v.monthlyPrice),
                yearlyPrice: orNull(v.yearlyPrice),
                maxUsers: count(v.maxUsers),
                maxMissions: count(v.maxMissions),
              });
              setPlan(undefined);
              notify('Formule enregistrée');
              await reload();
            }}
          />
        </Dialog>
      )}
    </>
  );
}
