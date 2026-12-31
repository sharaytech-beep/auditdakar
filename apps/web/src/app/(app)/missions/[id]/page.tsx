'use client';
import { formatAmount } from '@audit/shared';
import Link from 'next/link';
import { useState } from 'react';
import { Button, Card, Dialog, Form, Progress } from '@/components/ui';
import { VisaDots } from '@/components/visas';
import { date, post } from '@/lib/api';
import { useMission } from '@/lib/mission';

export default function MissionPage() {
  const { mission: m, reload, open, may } = useMission();
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-4">
      <Card title="Vue d'ensemble">
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {(
            [
              ['Avancement', <Progress key="p" value={m.progress} />],
              ['Seuil de signification', `${formatAmount(m.materiality)} FCFA`],
              ['Seuil de planification', `${formatAmount(m.planningMateriality)} FCFA`],
              ['Rapport prévu', date(m.reportOn)],
            ] as const
          ).map(([l, v]) => (
            <div key={l}>
              <dt className="mb-1 text-xs text-gris">{l}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card
        title="Suivi des visas par cycle"
        flush
        action={
          open &&
          may('worksheet.write') && (
            <Button kind="trait" onClick={() => setAdding(true)}>
              Ajouter une feuille
            </Button>
          )
        }
      >
        <table className="tableau">
          <thead>
            <tr>
              <th>Cycle</th>
              <th>Feuille</th>
              <th>Avancement</th>
              <th>Visas</th>
              <th className="n">Notes ouvertes</th>
            </tr>
          </thead>
          <tbody>
            {m.cycles.flatMap((c) =>
              c.worksheets.map((s) => (
                <tr key={s.id}>
                  <td className="font-medium">{c.code}</td>
                  <td>
                    <Link
                      className="text-canard hover:underline"
                      href={`/missions/${m.id}/feuilles/${s.id}`}
                    >
                      {s.title}
                    </Link>
                  </td>
                  <td>
                    <Progress value={s.progress} />
                  </td>
                  <td>
                    <VisaDots done={s.visas.length} circuit={m.circuit} />
                  </td>
                  <td className="n">{s.openNotes || '—'}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </Card>
      {adding && (
        <Dialog title="Ajouter une feuille de travail" onClose={() => setAdding(false)}>
          <Form
            submit="Ajouter"
            onCancel={() => setAdding(false)}
            fields={[
              {
                name: 'cycleCode',
                label: 'Cycle',
                type: 'select',
                required: true,
                options: m.cycles.map((c) => [c.code, `${c.code} · ${c.label}`]),
              },
              { name: 'title', label: 'Titre', required: true, max: 200 },
              { name: 'objectives', label: 'Objectifs', type: 'textarea', max: 5000 },
            ]}
            onSubmit={async (v) => {
              await post(`/missions/${m.id}/worksheets`, v);
              await reload();
              setAdding(false);
            }}
          />
        </Dialog>
      )}
    </div>
  );
}
