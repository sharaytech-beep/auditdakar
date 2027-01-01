'use client';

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
      <ol className="flex h-40 items-stretch border-b border-trait">
        {data.map((d, i) => (
          <li
            key={d.week}
            className="group relative flex flex-1 flex-col items-center justify-end rounded-t-lg transition-colors hover:bg-canard-clair/60"
          >
            <span className="mb-1 text-xs font-medium text-gris tabular-nums group-hover:text-canard-fonce">
              {d.count || ''}
            </span>
            <span
              className={`colonne w-6 max-w-[60%] rounded-t transition-colors ${i === data.length - 1 ? 'bg-moutarde group-hover:bg-moutarde-vif' : 'bg-canard group-hover:bg-canard-vif'}`}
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
