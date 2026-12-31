'use client';
import { Check, Lock, RotateCcw, Stamp } from 'lucide-react';
import { useState } from 'react';
import { Seal } from './seal';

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
  const next = LEVELS[done];
  return (
    <div className="relative">
      <div aria-hidden className="feuille absolute inset-0 rotate-[3.5deg]" />
      <div aria-hidden className="feuille absolute inset-0 -rotate-[1.5deg]" />
      <section
        aria-label="Exemple de feuille de travail"
        className="feuille relative p-5 text-sm sm:p-8"
      >
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-canard-fonce">Trésorerie</h2>
            <p className="text-gris">Société fictive, exercice 2026</p>
          </div>
          <span
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${next ? 'border-trait text-gris' : 'border-moutarde text-encre'}`}
          >
            {!next && <Lock size={13} aria-hidden />} {next ? 'En revue' : 'Verrouillée'}
          </span>
        </header>
        <table className="mt-6 w-full tabular-nums">
          <thead>
            <tr className="text-left text-xs text-gris">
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
              <tr key={label} className={`border-t border-trait ${code ? '' : 'font-semibold'}`}>
                <td className="py-2.5 pr-2 text-gris">{code}</td>
                <td className="py-2.5">{label}</td>
                <td className="py-2.5 text-right whitespace-nowrap">{n}</td>
                <td className="hidden py-2.5 text-right whitespace-nowrap text-gris sm:table-cell">
                  {p}
                </td>
                <td className="py-2.5 text-right whitespace-nowrap">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="relative mt-6 border-t border-trait pt-5">
          <ol aria-live="polite" className="space-y-3">
            {LEVELS.map((l, i) => (
              <li key={l.role} className="flex items-center gap-3">
                <span
                  className={`flex size-8 flex-none items-center justify-center rounded-full ${i < done ? 'tampon bg-canard text-white' : 'border-[1.5px] border-dashed border-gris/50'}`}
                >
                  {i < done && <Check size={16} strokeWidth={3} aria-hidden />}
                </span>
                <span className="leading-tight">
                  <span className={`block font-medium ${i < done ? '' : 'text-gris'}`}>
                    {l.role}
                  </span>
                  <span className="block text-xs text-gris">
                    {i < done ? `Visé par ${l.name} à ${l.time}, empreinte ${l.mark}…` : 'À viser'}
                  </span>
                </span>
              </li>
            ))}
          </ol>
          {!next && (
            <Seal className="absolute -top-9 right-0 size-32 sm:-top-5 sm:right-2 sm:size-44" />
          )}
        </div>
        <button
          type="button"
          onClick={() => setDone(next ? done + 1 : 1)}
          className="bouton-trait mt-6 w-full"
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
    </div>
  );
}
