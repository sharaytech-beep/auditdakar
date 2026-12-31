'use client';
import { ROLE_LABELS, type GlobalRole } from '@audit/shared';
import Link from 'next/link';
import { Badge, Card, Empty, PageTitle, Progress, State } from '@/components/ui';
import { date, useApi } from '@/lib/api';

interface Dashboard {
  inProgress: number;
  late: number;
  openNotes: number;
  closed: number;
  missions: {
    id: string;
    entity: string;
    fiscalYear: number;
    progress: number;
    reportOn: string | null;
    late: boolean;
  }[];
  workload: {
    userId: string;
    name: string;
    role: GlobalRole;
    missions: number;
    openNotes: number;
  }[];
}

export default function DashboardPage() {
  const { data, error } = useApi<Dashboard>('/dashboard');
  return (
    <State data={data} error={error}>
      {data && (
        <>
          <PageTitle title="Tableau de bord du cabinet" />
          <dl className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ['Missions en cours', data.inProgress],
              ['Rapports en retard', data.late],
              ['Notes de revue ouvertes', data.openNotes],
              ['Missions clôturées', data.closed],
            ].map(([l, v]) => (
              <div key={l} className="rounded-lg border border-trait bg-white px-4 py-3">
                <dt className="text-xs text-gris">{l}</dt>
                <dd className="mt-1 text-2xl font-semibold text-canard-fonce tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Missions en cours" flush>
              {data.missions.length ? (
                <table className="tableau">
                  <thead>
                    <tr>
                      <th>Client</th>
                      <th>Exercice</th>
                      <th>Avancement</th>
                      <th>Rapport prévu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.missions.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <Link
                            className="font-medium text-canard hover:underline"
                            href={`/missions/${m.id}`}
                          >
                            {m.entity}
                          </Link>
                        </td>
                        <td>{m.fiscalYear}</td>
                        <td>
                          <Progress value={m.progress} />
                        </td>
                        <td>
                          {date(m.reportOn)} {m.late && <Badge tone="alerte">En retard</Badge>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <Empty>Aucune mission en cours.</Empty>
              )}
            </Card>
            <Card title="Charge par collaborateur" flush>
              <table className="tableau">
                <thead>
                  <tr>
                    <th>Collaborateur</th>
                    <th>Fonction</th>
                    <th className="n">Missions</th>
                    <th className="n">Notes à traiter</th>
                  </tr>
                </thead>
                <tbody>
                  {data.workload.map((w) => (
                    <tr key={w.userId}>
                      <td className="font-medium">{w.name}</td>
                      <td>{ROLE_LABELS[w.role]}</td>
                      <td className="n">{w.missions}</td>
                      <td className="n">{w.openNotes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        </>
      )}
    </State>
  );
}
