'use client';
import { ROLE_LABELS, type GlobalRole } from '@audit/shared';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { VisaWeeks } from '@/components/charts';
import { MissionMap, type MapMission, type Stage } from '@/components/mission-map';
import { SignTray, type Awaiting } from '@/components/sign-tray';
import { Empty, State } from '@/components/ui';
import { date, useApi } from '@/lib/api';
import { useMe } from '@/lib/me';

const STEPS = {
  PLANIFICATION: 'Planification',
  INTERIM: 'Intervention intérimaire',
  FINAL: 'Intervention finale',
  RAPPORT: 'Rapport',
};
interface Dashboard {
  inProgress: number;
  late: number;
  openNotes: number;
  closed: number;
  sheets: Record<Stage, number>;
  awaiting: Awaiting;
  deadlines: {
    missionId: string;
    entity: string;
    kind: keyof typeof STEPS;
    on: string;
    days: number;
  }[];
  visasByWeek: { week: string; count: number }[];
  cycles: { code: string; label: string; progress: number }[];
  missions: MapMission[];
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

const Block = ({
  title,
  className = '',
  children,
}: {
  title: ReactNode;
  className?: string;
  children: ReactNode;
}) => (
  <section className={`surface min-w-0 rounded-2xl p-5 lg:p-6 ${className}`}>
    <h2 className="mb-5 text-base font-semibold text-canard-fonce">{title}</h2>
    {children}
  </section>
);
const inWords = (days: number) =>
  days < -1
    ? `${-days} jours de retard`
    : days === -1
      ? '1 jour de retard'
      : days === 0
        ? "Aujourd'hui"
        : days === 1
          ? 'Demain'
          : `Dans ${days} jours`;

export default function DashboardPage() {
  const me = useMe();
  const { data, error } = useApi<Dashboard>('/dashboard');
  return (
    <State data={data} error={error}>
      {data && (
        <div className="space-y-5">
          <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5 pt-1">
            <h1 className="text-[1.7rem] font-semibold tracking-tight text-canard-fonce">
              Bonjour {me.fullName.split(' ')[0]}
            </h1>
            <dl className="grid w-full grid-cols-2 gap-x-6 gap-y-4 sm:flex sm:w-auto sm:gap-0">
              {(
                [
                  [data.inProgress > 1 ? 'Missions en cours' : 'Mission en cours', data.inProgress],
                  [data.late > 1 ? 'Rapports en retard' : 'Rapport en retard', data.late],
                  [data.openNotes > 1 ? 'Notes ouvertes' : 'Note ouverte', data.openNotes],
                  [data.closed > 1 ? 'Missions clôturées' : 'Mission clôturée', data.closed],
                ] as const
              ).map(([label, value], i) => (
                <div
                  key={label}
                  className="flex items-baseline gap-2 border-trait sm:border-l sm:px-5 sm:first:border-0 sm:first:pl-0 sm:last:pr-0"
                >
                  <dt className="order-last leading-tight text-gris">{label}</dt>
                  <dd
                    className={`text-[1.7rem] leading-none font-semibold tabular-nums ${i === 1 && value ? 'text-alerte' : 'text-canard-fonce'}`}
                  >
                    <Count to={value} />
                  </dd>
                </div>
              ))}
            </dl>
          </header>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
            <Block
              title={
                data.awaiting.total > 1
                  ? `${data.awaiting.total} feuilles attendent votre visa`
                  : data.awaiting.total
                    ? 'Une feuille attend votre visa'
                    : 'À viser'
              }
            >
              <SignTray data={data.awaiting} />
            </Block>
            <Block title="Prochaines échéances">
              {data.deadlines.length ? (
                <ol>
                  {data.deadlines.map((d) => (
                    <li key={d.missionId + d.kind} className="group/etape">
                      <Link
                        href={`/missions/${d.missionId}`}
                        className="group flex items-center gap-4 border-b border-trait py-2.5 group-last/etape:border-0"
                      >
                        <span
                          className={`w-12 flex-none text-lg leading-none font-semibold tabular-nums ${d.days < 0 ? 'text-alerte' : 'text-canard-fonce'}`}
                        >
                          {date(d.on).slice(0, 5)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium group-hover:underline">
                            {d.entity}
                          </span>
                          <span className="flex flex-wrap justify-between gap-x-3 text-xs text-gris">
                            {STEPS[d.kind]}
                            <span className={d.days < 0 ? 'font-medium text-alerte' : ''}>
                              {inWords(d.days)}
                            </span>
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              ) : (
                <Empty>Aucune échéance à venir.</Empty>
              )}
            </Block>
          </div>

          <Block title="Où en est chaque mission">
            {data.missions.length ? (
              <MissionMap missions={data.missions} cycles={data.cycles} sheets={data.sheets} />
            ) : (
              <Empty>Aucune mission en cours.</Empty>
            )}
          </Block>

          <div className="grid gap-5 xl:grid-cols-2">
            <Block title="Visas posés par semaine">
              <VisaWeeks data={data.visasByWeek} />
            </Block>
            <Block title="Charge de l'équipe">
              <ul>
                {data.workload.map((w) => (
                  <li
                    key={w.userId}
                    className="flex items-center gap-3 border-b border-trait py-2.5 last:border-0"
                  >
                    <span
                      aria-hidden
                      className="flex size-9 flex-none items-center justify-center rounded-full bg-canard-clair text-xs font-semibold text-canard-fonce"
                    >
                      {w.name
                        .split(' ')
                        .map((x) => x[0])
                        .slice(0, 2)
                        .join('')}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{w.name}</span>
                      <span className="block truncate text-xs text-gris">
                        {ROLE_LABELS[w.role]}
                      </span>
                    </span>
                    <span className="text-right sm:w-20">
                      <b className="font-semibold tabular-nums">{w.missions}</b>{' '}
                      <span className="text-xs text-gris">mission{w.missions > 1 ? 's' : ''}</span>
                    </span>
                    <span className="text-right sm:w-28">
                      <b className="font-semibold tabular-nums">{w.openNotes}</b>{' '}
                      <span className="text-xs text-gris">
                        note{w.openNotes > 1 ? 's' : ''}
                        <span className="hidden sm:inline"> à traiter</span>
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </Block>
          </div>
        </div>
      )}
    </State>
  );
}
