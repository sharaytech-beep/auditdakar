'use client';
import { Lock, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Badge, State } from '@/components/ui';
import { VisaDots } from '@/components/visas';
import { useApi } from '@/lib/api';
import { MissionContext } from '@/lib/mission';
import type { Mission } from '@/lib/types';

const TABS: [string, string][] = [
  ['', 'Dossier annuel'],
  ['/permanent', 'Dossier permanent'],
  ['/balances', 'Balances'],
  ['/maitresses', 'Feuilles maîtresses'],
  ['/pieces', 'Pièces'],
  ['/notes', 'Notes de revue'],
  ['/synthese', 'Synthèse'],
  ['/cloture', 'Clôture et report'],
  ['/parametres', 'Équipe et seuils'],
];

export default function MissionLayout({ children }: { children: ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const path = usePathname();
  const { data: mission, error, reload } = useApi<Mission>(`/missions/${id}`);
  const base = `/missions/${id}`;
  return (
    <State data={mission} error={error}>
      {mission && (
        <MissionContext.Provider value={{ mission, reload }}>
          <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-canard-fonce">
              {mission.entity.name}
            </h1>
            <span className="text-gris">Exercice {mission.fiscalYear}</span>
            <Badge tone={mission.status === 'EN_COURS' ? 'canard' : 'gris'}>
              {mission.status === 'EN_COURS'
                ? 'En cours'
                : mission.status === 'CLOTUREE'
                  ? 'Clôturée — lecture seule'
                  : 'Purgée'}
            </Badge>
          </header>
          <nav
            aria-label="Mission"
            className="mb-4 flex gap-1 overflow-x-auto border-b border-trait"
          >
            {TABS.map(([p, label]) => {
              const active = p
                ? path.startsWith(base + p)
                : path === base || path.startsWith(`${base}/feuilles`);
              return (
                <Link
                  key={p}
                  href={base + p}
                  aria-current={active ? 'page' : undefined}
                  className={`-mb-px border-b-2 px-3 py-2 whitespace-nowrap transition-colors ${active ? 'border-moutarde font-medium text-canard-fonce' : 'border-transparent text-gris hover:text-canard'}`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
          {path === base || path.startsWith(`${base}/feuilles`) ? (
            <div className="gap-4 xl:grid xl:grid-cols-[270px_minmax(0,1fr)]">
              <nav
                aria-label="Cycles"
                className="mb-4 max-h-72 surface self-start overflow-y-auto rounded-xl xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)]"
              >
                {mission.cycles.map((c) => (
                  <div key={c.code} className="border-b border-trait last:border-0">
                    <p className="flex justify-between gap-2 bg-fond px-3 py-1.5 text-xs font-medium text-gris">
                      <span>
                        {c.code} · {c.label}
                      </span>
                      <span className="whitespace-nowrap tabular-nums">{c.progress} %</span>
                    </p>
                    {c.worksheets.map((s) => {
                      const active = path === `${base}/feuilles/${s.id}`;
                      return (
                        <Link
                          key={s.id}
                          href={`${base}/feuilles/${s.id}`}
                          aria-current={active ? 'page' : undefined}
                          className={`block border-l-[3px] px-3 py-2 transition-colors ${active ? 'border-moutarde bg-canard-clair' : 'border-transparent hover:bg-canard-clair/50'}`}
                        >
                          <span className="block">{s.title}</span>
                          <span className="mt-1 flex items-center gap-2 text-xs text-gris">
                            <VisaDots done={s.visas.length} circuit={mission.circuit} />
                            {s.locked && <Lock size={12} aria-label="Verrouillée" />}
                            {s.openNotes > 0 && (
                              <span className="flex items-center gap-0.5 text-encre">
                                <MessageSquare size={12} aria-hidden />
                                {s.openNotes}
                                <span className="sr-only"> notes ouvertes</span>
                              </span>
                            )}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                ))}
              </nav>
              <div className="min-w-0">{children}</div>
            </div>
          ) : (
            children
          )}
        </MissionContext.Provider>
      )}
    </State>
  );
}
