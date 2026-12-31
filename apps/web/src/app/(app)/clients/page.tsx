'use client';
import { useState } from 'react';
import {
  Button,
  Card,
  Dialog,
  Empty,
  Form,
  orNull,
  PageTitle,
  State,
  type FieldDef,
  type Values,
} from '@/components/ui';
import { post, put, useApi } from '@/lib/api';
import { useMe } from '@/lib/me';

const KEYS = [
  'name',
  'legalForm',
  'rccm',
  'taxId',
  'sector',
  'address',
  'managers',
  'contactName',
  'contactEmail',
  'groupName',
] as const;
type Entity = Record<(typeof KEYS)[number], string | null> & {
  id: string;
  mandates: {
    id: string;
    type: string;
    firstYear: number;
    lastYear: number;
    appointedBy: string | null;
    coAuditor: string | null;
  }[];
};
const FIELDS: FieldDef[] = [
  { name: 'name', label: 'Raison sociale', required: true, max: 200 },
  { name: 'legalForm', label: 'Forme juridique', half: true, max: 40 },
  { name: 'sector', label: 'Secteur', half: true, max: 120 },
  { name: 'rccm', label: 'RCCM', half: true, max: 60 },
  { name: 'taxId', label: 'NINEA ou identifiant fiscal', half: true, max: 60 },
  { name: 'address', label: 'Adresse', max: 300 },
  { name: 'managers', label: 'Dirigeants', max: 500 },
  { name: 'contactName', label: 'Contact', half: true, max: 120 },
  { name: 'contactEmail', label: 'E-mail du contact', type: 'email', half: true },
  { name: 'groupName', label: 'Groupe', max: 160 },
];
export default function ClientsPage() {
  const me = useMe();
  const { data, error, reload } = useApi<Entity[]>('/entities');
  const [editing, setEditing] = useState<Entity | 'new'>();
  const [mandate, setMandate] = useState<Entity>();
  const write = me.can('entities.write');
  const save = async (v: Values) => {
    const body = Object.fromEntries(KEYS.map((k) => [k, orNull(v[k])]));
    await (editing === 'new'
      ? post('/entities', body)
      : put(`/entities/${(editing as Entity).id}`, body));
    setEditing(undefined);
    await reload();
  };
  return (
    <>
      <PageTitle title="Clients et mandats">
        {write && <Button onClick={() => setEditing('new')}>Nouveau client</Button>}
      </PageTitle>
      <State data={data} error={error}>
        <Card flush>
          {data?.length ? (
            <table className="tableau">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>RCCM / NINEA</th>
                  <th>Secteur</th>
                  <th>Mandats</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <span className="font-medium">{e.name}</span>
                      <span className="block text-xs text-gris">{e.legalForm}</span>
                    </td>
                    <td>
                      {e.rccm || '—'}
                      <span className="block text-xs text-gris">{e.taxId}</span>
                    </td>
                    <td>{e.sector || '—'}</td>
                    <td>
                      {e.mandates.length
                        ? e.mandates.map((m) => (
                            <span key={m.id} className="block">
                              {m.type === 'LEGAL' ? 'Légal' : 'Contractuel'} · {m.firstYear} à{' '}
                              {m.lastYear}
                            </span>
                          ))
                        : '—'}
                    </td>
                    <td className="n">
                      {write && (
                        <span className="flex justify-end gap-3">
                          <Button kind="lien" onClick={() => setEditing(e)}>
                            Modifier
                          </Button>
                          <Button kind="lien" onClick={() => setMandate(e)}>
                            Ajouter un mandat
                          </Button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>Aucun client.</Empty>
          )}
        </Card>
      </State>
      {editing && (
        <Dialog
          title={editing === 'new' ? 'Nouveau client' : 'Modifier le client'}
          onClose={() => setEditing(undefined)}
        >
          <Form
            fields={FIELDS}
            submit="Enregistrer"
            initial={
              editing === 'new' ? {} : Object.fromEntries(KEYS.map((k) => [k, editing[k] ?? '']))
            }
            onCancel={() => setEditing(undefined)}
            onSubmit={save}
          />
        </Dialog>
      )}
      {mandate && (
        <Dialog title={`Nouveau mandat — ${mandate.name}`} onClose={() => setMandate(undefined)}>
          <Form
            submit="Ajouter"
            onCancel={() => setMandate(undefined)}
            initial={{ type: 'LEGAL' }}
            fields={[
              {
                name: 'type',
                label: 'Type',
                type: 'select',
                required: true,
                half: true,
                options: [
                  ['LEGAL', 'Audit légal'],
                  ['CONTRACTUEL', 'Audit contractuel'],
                ],
              },
              {
                name: 'appointedOn',
                label: 'Date de nomination',
                type: 'date',
                required: true,
                half: true,
              },
              {
                name: 'firstYear',
                label: 'Premier exercice',
                type: 'number',
                required: true,
                half: true,
              },
              {
                name: 'lastYear',
                label: 'Dernier exercice',
                type: 'number',
                required: true,
                half: true,
              },
              { name: 'appointedBy', label: 'Organe de nomination', max: 160 },
              { name: 'coAuditor', label: 'Co-commissaire', max: 160 },
            ]}
            onSubmit={async (v) => {
              await post(`/entities/${mandate.id}/mandates`, {
                type: v.type,
                appointedOn: v.appointedOn,
                firstYear: Number(v.firstYear),
                lastYear: Number(v.lastYear),
                appointedBy: orNull(v.appointedBy),
                coAuditor: orNull(v.coAuditor),
              });
              setMandate(undefined);
              await reload();
            }}
          />
        </Dialog>
      )}
    </>
  );
}
