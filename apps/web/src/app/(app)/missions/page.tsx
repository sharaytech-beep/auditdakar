'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MISSION_FIELDS, missionBody } from '@/components/mission-form';
import {
  Badge,
  Button,
  Card,
  Dialog,
  Empty,
  Form,
  PageTitle,
  Progress,
  State,
} from '@/components/ui';
import { date, post, useApi } from '@/lib/api';
import { useMe } from '@/lib/me';
import type { MissionRow } from '@/lib/types';

interface Entity {
  id: string;
  name: string;
  mandates: { id: string; type: string; firstYear: number; lastYear: number }[];
}
const STATUS: Record<string, string> = {
  EN_COURS: 'En cours',
  CLOTUREE: 'Clôturée',
  PURGEE: 'Purgée',
};

function NewMission({ onClose }: { onClose: () => void }) {
  const { data } = useApi<Entity[]>('/entities');
  const router = useRouter();
  const mandates = (data ?? []).flatMap((e) =>
    e.mandates.map((m): [string, string] => [
      m.id,
      `${e.name} — ${m.type === 'LEGAL' ? 'légal' : 'contractuel'} ${m.firstYear}-${m.lastYear}`,
    ]),
  );
  const year = new Date().getFullYear();
  if (data && !mandates.length)
    return <Empty>Créez d&apos;abord un client et son mandat dans « Clients et mandats ».</Empty>;
  return (
    <State data={data}>
      <Form
        submit="Créer la mission"
        onCancel={onClose}
        initial={{
          fiscalYear: String(year),
          startsOn: `${year}-01-01`,
          endsOn: `${year}-12-31`,
          variationPercent: '10',
          visaLevels: '3',
        }}
        fields={[
          {
            name: 'mandateId',
            label: 'Client et mandat',
            type: 'select',
            options: mandates,
            required: true,
          },
          { name: 'fiscalYear', label: 'Exercice', type: 'number', required: true },
          ...MISSION_FIELDS,
        ]}
        onSubmit={async (v) => {
          const m = await post<{ id: string }>('/missions', {
            mandateId: v.mandateId,
            fiscalYear: Number(v.fiscalYear),
            ...missionBody(v),
          });
          router.push(`/missions/${m.id}`);
        }}
      />
    </State>
  );
}

export default function MissionsPage() {
  const me = useMe();
  const { data, error } = useApi<MissionRow[]>('/missions');
  const [creating, setCreating] = useState(false);
  const [f, setF] = useState({ text: '', year: '', status: '' });
  const rows = (data ?? []).filter(
    (m) =>
      (!f.text || `${m.entity} ${m.partner}`.toLowerCase().includes(f.text.toLowerCase())) &&
      (!f.year || String(m.fiscalYear) === f.year) &&
      (!f.status || m.status === f.status),
  );
  return (
    <>
      <PageTitle
        title="Missions"
        subtitle={
          me.can('missions.readAll')
            ? 'Toutes les missions du cabinet'
            : 'Les missions dont vous êtes membre'
        }
      >
        {me.can('missions.create') && (
          <Button onClick={() => setCreating(true)}>Nouvelle mission</Button>
        )}
      </PageTitle>
      <div className="mb-3 flex flex-wrap gap-2">
        <input
          type="search"
          aria-label="Rechercher"
          placeholder="Client ou associé"
          className="champ max-w-60"
          value={f.text}
          onChange={(e) => setF({ ...f, text: e.target.value })}
        />
        <select
          aria-label="Exercice"
          className="champ max-w-40"
          value={f.year}
          onChange={(e) => setF({ ...f, year: e.target.value })}
        >
          <option value="">Tous les exercices</option>
          {[...new Set((data ?? []).map((m) => m.fiscalYear))].map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
        <select
          aria-label="Statut"
          className="champ max-w-40"
          value={f.status}
          onChange={(e) => setF({ ...f, status: e.target.value })}
        >
          <option value="">Tous les statuts</option>
          {Object.entries(STATUS).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <State data={data} error={error}>
        <Card flush>
          {rows.length ? (
            <table className="tableau">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Exercice</th>
                  <th>Mandat</th>
                  <th>Associé</th>
                  <th>Avancement</th>
                  <th>Rapport prévu</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <Link
                        href={`/missions/${m.id}`}
                        className="font-medium text-canard hover:underline"
                      >
                        {m.entity}
                      </Link>
                    </td>
                    <td>{m.fiscalYear}</td>
                    <td>{m.type === 'LEGAL' ? 'Légal' : 'Contractuel'}</td>
                    <td>{m.partner || '—'}</td>
                    <td>
                      <Progress value={m.progress} />
                    </td>
                    <td>{date(m.reportOn)}</td>
                    <td>
                      <Badge tone={m.status === 'EN_COURS' ? 'canard' : 'gris'}>
                        {STATUS[m.status]}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>Aucune mission à afficher.</Empty>
          )}
        </Card>
      </State>
      {creating && (
        <Dialog wide title="Nouvelle mission" onClose={() => setCreating(false)}>
          <NewMission onClose={() => setCreating(false)} />
        </Dialog>
      )}
    </>
  );
}
