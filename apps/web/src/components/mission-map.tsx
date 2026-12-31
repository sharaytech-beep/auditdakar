'use client';
import { Check } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { date } from '@/lib/api';

/** Une teinte, du clair au foncé : plus la feuille avance, plus la couleur est profonde. */
const STAGES = [
  ['toStart', 'À commencer'],
  ['inProgress', 'En cours'],
  ['inReview', 'En revue'],
  ['locked', 'Verrouillées'],
] as const;
export type Stage = (typeof STAGES)[number][0];
const STATE: Record<Stage, string> = {
  toStart: 'à commencer',
  inProgress: 'en cours',
  inReview: 'en revue',
  locked: 'verrouillée',
};
export interface MapMission {
  id: string;
  entity: string;
  fiscalYear: number;
  progress: number;
  reportOn: string | null;
  late: boolean;
  visaLevels: number;
  cells: ({
    stage: Stage;
    progress: number;
    visas: number;
    mine: boolean;
    sheetId: string | null;
  } | null)[];
}
type Cell = NonNullable<MapMission['cells'][number]>;
const LAYOUT =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 xl:grid-cols-[13.5rem_minmax(0,1fr)_7.5rem]';

/** Toutes les missions en un regard : une ligne par mission, une case par cycle. */
export function MissionMap({
  missions,
  cycles,
  sheets,
}: {
  missions: MapMission[];
  cycles: { code: string; label: string; progress: number }[];
  sheets: Record<Stage, number>;
}) {
  const [at, setAt] = useState<{ row: number; col: number } | null>(null);
  const [only, setOnly] = useState<Stage | 'mine' | null>(null);
  const columns = { gridTemplateColumns: `repeat(${cycles.length}, minmax(0, 1fr))` };
  const describe = (c: Cell, levels: number) =>
    `${STATE[c.stage]}${c.stage === 'inReview' ? `, ${c.visas} visa${c.visas > 1 ? 's' : ''} sur ${levels}` : c.stage === 'inProgress' ? ` à ${c.progress} %` : ''}${c.mine ? ', votre visa est attendu' : ''}`;
  const seen = at && missions[at.row]?.cells[at.col];
  const filters = [
    ...STAGES.map(([key, label]) => ({ key, label, count: sheets[key] })),
    { key: 'mine' as const, label: 'Votre visa', count: null },
  ];
  return (
    <div className="relative" onPointerLeave={() => setAt(null)}>
      <div className="mb-4 flex flex-wrap items-center gap-x-1 gap-y-1">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={only === f.key}
            onClick={() => setOnly(only === f.key ? null : f.key)}
            className={`flex min-h-9 items-center gap-2 rounded-lg px-2.5 transition-colors ${only === f.key ? 'bg-canard-clair text-canard-fonce' : 'hover:bg-canard-clair/50'}`}
          >
            <span
              className="etat !size-3.5 !rounded-[3px]"
              data-stage={f.key === 'mine' ? undefined : f.key}
              style={
                f.key === 'mine'
                  ? { boxShadow: 'inset 0 0 0 2px var(--color-moutarde)' }
                  : undefined
              }
            >
              {f.key === 'inProgress' && (
                <span className="absolute inset-x-0 bottom-0 h-1/2 bg-[#5aa3af]" />
              )}
            </span>
            {f.label}
            {f.count !== null && <b className="font-semibold tabular-nums">{f.count}</b>}
          </button>
        ))}
        <p aria-hidden className="absolute -top-11 right-0 hidden text-gris md:block">
          {at && seen ? (
            <span>
              <b className="font-semibold text-canard-fonce">
                {cycles[at.col]!.code} · {cycles[at.col]!.label}
              </b>
              , {describe(seen, missions[at.row]!.visaLevels)}
            </span>
          ) : null}
        </p>
      </div>
      <div className={LAYOUT} aria-hidden>
        <span className="hidden xl:block" />
        <div className="col-span-2 grid gap-1 xl:col-span-1 xl:gap-1.5" style={columns}>
          {cycles.map((c, i) => (
            <span
              key={c.code}
              title={c.label}
              className={`rounded text-center text-[10px] font-medium transition-colors sm:text-xs ${at?.col === i ? 'text-canard' : 'text-gris'}`}
            >
              {c.code}
            </span>
          ))}
        </div>
        <span className="hidden pl-3 text-xs text-gris xl:block">Rapport prévu</span>
      </div>
      <ul className="mt-1">
        {missions.map((m, row) => (
          <li
            key={m.id}
            className={`${LAYOUT} border-b border-trait py-2.5 transition-colors ${at?.row === row ? 'bg-canard-clair/30' : ''}`}
          >
            <Link
              href={`/missions/${m.id}`}
              className="group min-w-0 xl:pl-1"
              aria-label={`${m.entity}, exercice ${m.fiscalYear}, ${m.progress} %`}
            >
              <span className="block truncate font-medium text-canard-fonce group-hover:underline">
                {m.entity}
              </span>
              <span className="mt-1 flex items-center gap-2 text-xs text-gris tabular-nums">
                <span className="h-1 w-20 overflow-hidden rounded bg-trait">
                  <span
                    className="jauge block h-full rounded bg-canard"
                    style={{ width: `${m.progress}%` }}
                  />
                </span>
                {m.progress} %
              </span>
            </Link>
            <div
              className="order-last col-span-2 grid gap-1 xl:order-none xl:col-span-1 xl:gap-1.5"
              style={columns}
            >
              {m.cells.map((c, col) =>
                c ? (
                  <Link
                    key={col}
                    href={`/missions/${m.id}${c.sheetId ? `/feuilles/${c.sheetId}` : ''}`}
                    aria-label={`${m.entity}, ${cycles[col]!.code} ${cycles[col]!.label} : ${describe(c, m.visaLevels)}`}
                    onPointerEnter={() => setAt({ row, col })}
                    onFocus={() => setAt({ row, col })}
                    onBlur={() => setAt(null)}
                    className="etat"
                    data-stage={c.stage}
                    data-mine={c.mine || undefined}
                    style={{
                      animationDelay: `${(row + col) * 22}ms`,
                      opacity: only && (only === 'mine' ? !c.mine : c.stage !== only) ? 0.16 : 1,
                    }}
                  >
                    {c.stage === 'locked' ? (
                      <Check size={14} strokeWidth={3} aria-hidden />
                    ) : c.stage === 'inReview' ? (
                      `${c.visas}/${m.visaLevels}`
                    ) : c.stage === 'inProgress' ? (
                      <span
                        className="absolute inset-x-0 bottom-0 bg-[#5aa3af]"
                        style={{ height: `${Math.max(8, c.progress)}%` }}
                      />
                    ) : null}
                  </Link>
                ) : (
                  <span key={col} />
                ),
              )}
            </div>
            <p className="pl-3 text-right tabular-nums xl:text-left">
              {date(m.reportOn)}
              {m.late && <span className="block text-xs font-medium text-alerte">En retard</span>}
            </p>
          </li>
        ))}
      </ul>
      <div className={`${LAYOUT} pt-2.5 text-xs text-gris`}>
        <span className="col-span-2 xl:col-span-1 xl:pl-1">Avancement moyen du cycle, en %</span>
        <div className="col-span-2 grid gap-1 xl:col-span-1 xl:gap-1.5" style={columns}>
          {cycles.map((c, i) => (
            <span
              key={c.code}
              className={`text-center font-medium tabular-nums ${at?.col === i ? 'text-canard' : ''}`}
            >
              {c.progress}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
