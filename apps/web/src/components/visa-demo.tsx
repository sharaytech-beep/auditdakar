'use client';
import { Check, Link2, Lock, RotateCcw, Stamp } from 'lucide-react';
import { useRef, useState, type PointerEvent } from 'react';

const LEVELS = [
  { role: 'Auditeur', name: 'Ibrahima', time: '09:12', mark: '7c1e' },
  { role: 'Chef de mission', name: 'Fatou', time: '10:40', mark: 'a94f' },
  { role: 'Associé signataire', name: 'Moussa', time: '11:05', mark: '3d08' },
];
const ROWS = [
  ['521', 'Banques locales', '48 250 000', '41 900 000', '+15,2 %'],
  ['571', 'Caisse', '1 240 000', '1 310 000', '−5,3 %'],
  ['', 'Total', '49 490 000', '43 210 000', '+14,5 %'],
];

/** La règle centrale de l'application, à essayer : chaque visa s'inscrit, le dernier verrouille la feuille. */
export function VisaDemo() {
  const [done, setDone] = useState(1);
  const ref = useRef<HTMLDivElement>(null);
  const next = LEVELS[done];
  const tilt = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    ref.current.style.setProperty('--x', String((e.clientX - r.left) / r.width - 0.5));
    ref.current.style.setProperty('--y', String((e.clientY - r.top) / r.height - 0.5));
  };
  const rest = () => {
    ref.current?.style.setProperty('--x', '0');
    ref.current?.style.setProperty('--y', '0');
  };
  return (
    <div className="perspective-[1400px]" onPointerMove={tilt} onPointerLeave={rest}>
      <div ref={ref} className="incline relative">
        <section
          aria-label="Exemple de feuille de travail"
          className="verre relative overflow-hidden rounded-3xl p-5 sm:p-7"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Trésorerie</h2>
              <p className="text-sm text-white/75">Exercice 2026, société fictive</p>
            </div>
            <span
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors duration-500 ${next ? 'bg-white/15' : 'bg-moutarde text-canard-nuit'}`}
            >
              {next ? (
                'En revue'
              ) : (
                <>
                  <Lock size={13} aria-hidden /> Verrouillée
                </>
              )}
            </span>
          </header>
          <table className="mt-5 w-full text-[13px] tabular-nums sm:text-sm">
            <thead>
              <tr className="text-left text-xs text-white/70">
                <th className="pb-2 font-normal" colSpan={2}>
                  Compte
                </th>
                <th className="pb-2 text-right font-normal">2026</th>
                <th className="hidden pb-2 text-right font-normal sm:table-cell">2025</th>
                <th className="pb-2 text-right font-normal">Variation</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([code, label, n, p, v]) => (
                <tr
                  key={label}
                  className={`border-t border-white/15 ${code ? '' : 'font-semibold'}`}
                >
                  <td className="py-2 pr-2 text-white/70">{code}</td>
                  <td className="py-2">{label}</td>
                  <td className="py-2 text-right whitespace-nowrap">{n}</td>
                  <td className="hidden py-2 text-right whitespace-nowrap text-white/75 sm:table-cell">
                    {p}
                  </td>
                  <td className="py-2 text-right whitespace-nowrap">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ol className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
            {LEVELS.map((l, i) => (
              <li
                key={l.role}
                className={`rounded-xl border px-2.5 py-3 transition-colors duration-500 sm:px-3 ${i < done ? 'border-white/40 bg-white/20' : 'border-dashed border-white/30'}`}
              >
                <span
                  className={`flex size-8 items-center justify-center rounded-full ${i < done ? 'tampon bg-white text-canard' : 'border border-white/35'}`}
                >
                  {i < done && <Check size={17} strokeWidth={3} aria-hidden />}
                </span>
                <span className="mt-2 block text-xs leading-tight font-medium sm:text-[13px]">
                  {l.role}
                </span>
                <span className="mt-0.5 block text-xs text-white/75">
                  {i < done ? `Visé à ${l.time}` : 'À viser'}
                </span>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => setDone(next ? done + 1 : 1)}
            className="bouton-clair mt-5 w-full"
          >
            {next ? (
              <>
                <Stamp size={18} aria-hidden /> Viser en tant que {next.role.toLowerCase()}
              </>
            ) : (
              <>
                <RotateCcw size={17} aria-hidden /> Recommencer
              </>
            )}
          </button>
        </section>
        <section
          aria-label="Exemple de piste d'audit"
          className="verre mt-3 rounded-2xl px-5 py-4 text-[13px] sm:mr-10 sm:-ml-6"
        >
          <h2 className="flex items-center gap-2 font-medium">
            <Link2 size={15} aria-hidden /> Piste d&apos;audit
          </h2>
          <ul aria-live="polite" className="mt-2 min-h-[4.6rem] space-y-1">
            {LEVELS.slice(0, done).map((l) => (
              <li key={l.role} className="ligne flex justify-between gap-3 text-white/85">
                <span>
                  {l.time} {l.name} a visé la feuille
                </span>
                <span className="text-white/70 tabular-nums">empreinte {l.mark}…</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
