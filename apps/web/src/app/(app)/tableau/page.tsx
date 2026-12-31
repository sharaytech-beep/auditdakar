'use client';
import { ROLE_LABELS, type GlobalRole } from '@audit/shared';
import { BadgeCheck, CalendarClock, FolderKanban, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CycleBars, SheetsRing, VisaWeeks, type SheetStages } from '@/components/charts';
import { Badge, Card, Empty, PageTitle, Progress, State } from '@/components/ui';
import { date, useApi } from '@/lib/api';
import { useMe } from '@/lib/me';

interface Dashboard {
  inProgress: number;
  late: number;
  openNotes: number;
  closed: number;
  sheets: SheetStages;
  visasByWeek: { week: string; count: number }[];
  cycles: { code: string; label: string; progress: number }[];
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

/** Chiffre qui monte à l'ouverture ; affiché directement si l'ordinateur demande moins d'animations. */
function Count({ to }: { to: number }) {
  const [n, setN] = useState(to);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setN(to);
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(t) {
      const p = Math.min(1, Math.max(0, t - start) / 700);
      setN(Math.round(to * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return <>{n}</>;
}

export default function DashboardPage() {
  const me = useMe();
  const { data, error } = useApi<Dashboard>('/dashboard');
  return (
    <State data={data} error={error}>
      {data && (
        <>
          <PageTitle
            title={`Bonjour ${me.fullName.split(' ')[0]}`}
            subtitle="Tableau de bord du cabinet"
          />
          <dl className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(
              [
                ['Missions en cours', data.inProgress, FolderKanban],
                ['Rapports en retard', data.late, CalendarClock],
                ['Notes de revue ouvertes', data.openNotes, MessageSquare],
                ['Missions clôturées', data.closed, BadgeCheck],
              ] as const
            ).map(([l, v, Icon], i) => (
              <div
                key={l}
                onPointerMove={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  e.currentTarget.style.setProperty('--lx', `${e.clientX - r.left}px`);
                  e.currentTarget.style.setProperty('--ly', `${e.clientY - r.top}px`);
                }}
                className={`entree eclaire flex flex-col justify-between gap-3 rounded-xl p-4 transition-transform duration-300 hover:-translate-y-1 ${i ? 'surface' : 'scene text-white'}`}
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <dt className={`flex items-start justify-between gap-2 ${i ? 'text-gris' : ''}`}>
                  {l} <Icon size={18} strokeWidth={1.7} aria-hidden />
                </dt>
                <dd
                  className={`text-4xl font-semibold tabular-nums ${i === 1 && v > 0 ? 'text-alerte' : i ? 'text-canard-fonce' : ''}`}
                >
                  <Count to={v} />
                </dd>
              </div>
            ))}
          </dl>
          <div className="mb-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <Card title="Feuilles de travail">
              <SheetsRing data={data.sheets} />
            </Card>
            <Card title="Visas posés par semaine">
              <VisaWeeks data={data.visasByWeek} />
            </Card>
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <Card title="Avancement moyen par cycle">
              <CycleBars data={data.cycles} />
            </Card>
            <div className="grid gap-4">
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
          </div>
        </>
      )}
    </State>
  );
}
