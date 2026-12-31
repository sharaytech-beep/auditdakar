'use client';
import { useState } from 'react';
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
  useAction,
} from '@/components/ui';
import { date, post, put, useApi } from '@/lib/api';

const COUNTRIES: [string, string][] = [
  ['SN', 'Sénégal'],
  ['BJ', 'Bénin'],
  ['BF', 'Burkina Faso'],
  ['CM', 'Cameroun'],
  ['CF', 'Centrafrique'],
  ['KM', 'Comores'],
  ['CG', 'Congo'],
  ['CD', 'Congo (RDC)'],
  ['CI', "Côte d'Ivoire"],
  ['GA', 'Gabon'],
  ['GN', 'Guinée'],
  ['GW', 'Guinée-Bissau'],
  ['GQ', 'Guinée équatoriale'],
  ['ML', 'Mali'],
  ['NE', 'Niger'],
  ['TD', 'Tchad'],
  ['TG', 'Togo'],
];
export default function PlatformPage() {
  const { data, error, reload } = useApi<
    {
      id: string;
      name: string;
      orderNumber: string | null;
      country: string;
      suspended: boolean;
      members: number;
      createdAt: string;
    }[]
  >('/platform/cabinets');
  const [creating, setCreating] = useState(false);
  const { busy, run } = useAction();
  return (
    <>
      <PageTitle
        title="Cabinets"
        subtitle="Administration de la plateforme, sans accès aux dossiers d'audit"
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
                  <th className="n">Utilisateurs</th>
                  <th>Créé le</th>
                  <th>État</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <span className="font-medium">{c.name}</span>
                      <span className="block text-xs text-gris">{c.orderNumber}</span>
                    </td>
                    <td>{COUNTRIES.find(([k]) => k === c.country)?.[1] ?? c.country}</td>
                    <td className="n">{c.members}</td>
                    <td>{date(c.createdAt)}</td>
                    <td>
                      <Badge tone={c.suspended ? 'alerte' : 'canard'}>
                        {c.suspended ? 'Suspendu' : 'Actif'}
                      </Badge>
                    </td>
                    <td className="n">
                      <Button
                        kind="lien"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            await put(
                              `/platform/cabinets/${c.id}/${c.suspended ? 'activation' : 'suspension'}`,
                            );
                            await reload();
                          })
                        }
                      >
                        {c.suspended ? 'Réactiver' : 'Suspendre'}
                      </Button>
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
                options: COUNTRIES,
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
