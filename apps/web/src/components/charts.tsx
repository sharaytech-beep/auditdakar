'use client';
import { useState } from 'react';

/** Une teinte, du clair au foncé : plus la feuille avance, plus la couleur est profonde (contrastes vérifiés). */
const STAGES = [
  { key: 'toStart', label: 'À commencer', color: '#dde4e6' },
  { key: 'inProgress', label: 'En cours', color: '#5aa3af' },
  { key: 'inReview', label: 'En revue', color: '#1f7d8c' },
  { key: 'locked', label: 'Verrouillées', color: '#0a434d' },
] as const;
export type SheetStages = Record<(typeof STAGES)[number]['key'], number>;

export function SheetsRing({ data }: { data: SheetStages }) {
  const [at, setAt] = useState<number | null>(null);
  const total = STAGES.reduce((n, s) => n + data[s.key], 0);
  const LENGTH = 2 * Math.PI * 70;
  const visible = STAGES.filter((s) => data[s.key]).length;
  const gap = visible > 1 ? 3 : 0;
  let start = 0;
  const focus = at === null ? null : STAGES[at]!;
  return (
    <div className="flex min-h-60 flex-wrap items-center justify-center gap-6 sm:flex-nowrap">
      <div className="relative size-44 flex-none">
        <svg
          viewBox="0 0 180 180"
          role="img"
          aria-label={`${total} feuilles : ${STAGES.map((s) => `${data[s.key]} ${s.label.toLowerCase()}`).join(', ')}`}
          className="anneau size-full -rotate-90"
        >
          {STAGES.map((s, i) => {
            const size = total ? (data[s.key] / total) * LENGTH : 0;
            const offset = start;
            start += size;
            return size ? (
              <circle
                key={s.key}
                cx="90"
                cy="90"
                r="70"
                fill="none"
                stroke={s.color}
                strokeWidth={at === i ? 25 : 20}
                strokeDasharray={`${Math.max(1.5, size - gap)} ${LENGTH}`}
                strokeDashoffset={-offset}
                opacity={at === null || at === i ? 1 : 0.45}
                className="transition-all duration-200"
                onPointerEnter={() => setAt(i)}
                onPointerLeave={() => setAt(null)}
              />
            ) : null;
          })}
        </svg>
        <p className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-semibold text-canard-fonce">
            {focus ? data[focus.key] : total}
          </span>
          <span className="text-xs text-gris">
            {focus ? focus.label.toLowerCase() : 'feuilles'}
          </span>
        </p>
      </div>
      <ul className="w-full max-w-60">
        {STAGES.map((s, i) => (
          <li
            key={s.key}
            onPointerEnter={() => setAt(i)}
            onPointerLeave={() => setAt(null)}
            className={`flex items-center gap-2.5 rounded-lg px-2 py-2 transition-colors ${at === i ? 'bg-canard-clair' : ''}`}
          >
            <span
              className="size-3 flex-none rounded-[4px] ring-1 ring-canard-nuit/10"
              style={{ background: s.color }}
            />
            <span className="flex-1">{s.label}</span>
            <span className="font-semibold tabular-nums">{data[s.key]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const day = (iso: string) => {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
};
export function VisaWeeks({ data }: { data: { week: string; count: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((n, d) => n + d.count, 0);
  return (
    <>
      <p className="mb-3 text-gris">
        <b className="text-encre">{total}</b> visa{total > 1 ? 's' : ''} en huit semaines
      </p>
      <ol className="flex h-44 items-stretch border-b border-trait">
        {data.map((d, i) => (
          <li
            key={d.week}
            className="group relative flex flex-1 flex-col items-center justify-end rounded-t-lg transition-colors hover:bg-canard-clair/60"
          >
            <span className="mb-1 text-xs font-medium text-gris tabular-nums group-hover:text-canard-fonce">
              {d.count || ''}
            </span>
            <span
              className="colonne w-6 max-w-[60%] rounded-t bg-canard transition-colors group-hover:bg-canard-vif"
              style={{ height: `${(d.count / max) * 80}%`, animationDelay: `${i * 45}ms` }}
            />
            <span
              role="tooltip"
              className="flottant pointer-events-none absolute bottom-full z-10 hidden px-3 py-2 text-xs whitespace-nowrap group-hover:block"
            >
              Semaine du {day(d.week)} : <b>{d.count}</b> visa{d.count > 1 ? 's' : ''}
            </span>
          </li>
        ))}
      </ol>
      <ol aria-hidden className="mt-1.5 flex text-xs text-gris tabular-nums">
        {data.map((d) => (
          <li key={d.week} className="flex-1 text-center">
            {day(d.week)}
          </li>
        ))}
      </ol>
    </>
  );
}

export const CycleBars = ({
  data,
}: {
  data: { code: string; label: string; progress: number }[];
}) => (
  <ul className="space-y-0.5">
    {data.map((c, i) => (
      <li
        key={c.code}
        title={`${c.code} · ${c.label} : ${c.progress} %`}
        className="grid grid-cols-[1.9rem_minmax(0,1.75fr)_minmax(0,1fr)_2.6rem] items-center gap-2.5 rounded-lg px-2 py-[7px] transition-colors hover:bg-canard-clair/60"
      >
        <span className="text-xs font-medium text-gris">{c.code}</span>
        <span className="truncate">{c.label}</span>
        <span className="h-2.5 overflow-hidden rounded-r bg-trait/70">
          <span
            className="jauge block h-full rounded-r bg-canard"
            style={{ width: `${c.progress}%`, animationDelay: `${i * 35}ms` }}
          />
        </span>
        <span className="text-right text-xs font-medium tabular-nums">{c.progress} %</span>
      </li>
    ))}
  </ul>
);
