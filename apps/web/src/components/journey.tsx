'use client';
import { Check, FileArchive, FileText, Lock, MessageSquare, Repeat2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';

const Line = ({ children, end }: { children: ReactNode; end?: ReactNode }) => (
  <li className="flex items-center justify-between gap-3 border-b border-trait py-3 last:border-0">
    <span className="flex items-center gap-2.5">{children}</span>
    <span className="text-right text-sm text-gris">{end}</span>
  </li>
);
const Tick = () => (
  <span className="flex size-5 flex-none items-center justify-center rounded-full bg-canard text-white">
    <Check size={13} strokeWidth={3} aria-hidden />
  </span>
);

const STEPS: { name: string; title: string; text: string; view: ReactNode }[] = [
  {
    name: 'Mandat',
    title: 'Ouvrez le mandat une fois, suivez-le chaque année',
    text: 'Le client, le mandat légal ou contractuel et le dossier permanent restent en place. Chaque exercice devient une mission, avec son équipe et ses seuils.',
    view: (
      <ol className="grid grid-cols-3 gap-3">
        {[2026, 2027, 2028, 2029, 2030, 2031].map((y, i) => (
          <li
            key={y}
            className={`rounded-xl px-3 py-4 text-center ${i ? 'border border-dashed border-trait text-gris' : 'bg-canard text-white'}`}
          >
            <span className="block text-xl font-semibold tabular-nums">{y}</span>
            <span className="text-xs">{i ? 'À venir' : 'En cours'}</span>
          </li>
        ))}
      </ol>
    ),
  },
  {
    name: 'Balance',
    title: 'Importez la balance, les feuilles se remplissent',
    text: "Excel ou CSV : les colonnes sont reconnues et l'équilibre est contrôlé avant l'import. Les comptes alimentent ensuite les feuilles maîtresses, comparées à l'exercice précédent.",
    view: (
      <>
        {['Débit', 'Crédit'].map((l) => (
          <div key={l} className="mb-4">
            <p className="mb-1.5 flex justify-between">
              <span>{l}</span>
              <span className="font-medium tabular-nums">812 400 000 FCFA</span>
            </p>
            <div className="h-3 overflow-hidden rounded-full bg-trait">
              <div className="jauge h-full rounded-full bg-canard" />
            </div>
          </div>
        ))}
        <p className="flex items-center gap-2 font-medium text-canard-fonce">
          <Tick /> Balance équilibrée, prête à importer
        </p>
      </>
    ),
  },
  {
    name: 'Feuilles',
    title: 'Documentez chaque cycle au même endroit',
    text: 'Diligences, questionnaires, pièces et conclusion : la trame de chaque cycle est prête. Votre cabinet peut adapter le référentiel.',
    view: (
      <ul>
        <Line end="Fait">
          <Tick /> Obtenir les confirmations des banques
        </Line>
        <Line end="Fait">
          <Tick /> Revoir les états de rapprochement
        </Line>
        <Line end="Relevé.pdf">
          <FileText size={18} className="flex-none text-canard" aria-hidden /> Pièce jointe analysée
        </Line>
      </ul>
    ),
  },
  {
    name: 'Revue',
    title: 'Faites circuler les notes, puis visez',
    text: "Le chef de mission pose une question, l'auditeur répond, la note se ferme. Le visa suit l'ordre hiérarchique que vous avez choisi, et le dernier verrouille la feuille.",
    view: (
      <div className="space-y-3">
        <p className="mr-8 rounded-2xl rounded-bl-sm bg-canard-clair px-4 py-3">
          <span className="mb-0.5 flex items-center gap-1.5 text-xs text-gris">
            <MessageSquare size={13} aria-hidden /> Chef de mission
          </span>
          Le solde de décembre est-il justifié ?
        </p>
        <p className="ml-8 rounded-2xl rounded-br-sm bg-canard px-4 py-3 text-white">
          <span className="mb-0.5 block text-xs text-white/80">Auditeur</span>
          Oui, le relevé est joint à la feuille.
        </p>
      </div>
    ),
  },
  {
    name: 'Clôture',
    title: 'Clôturez, exportez, reprenez en N+1',
    text: "La synthèse sort en PDF et le dossier complet en archive ZIP. L'exercice clos passe en lecture seule, et le suivant reprend ce qui doit l'être.",
    view: (
      <ul>
        <Line end="PDF">
          <FileText size={18} className="flex-none text-canard" aria-hidden /> Synthèse de la
          mission
        </Line>
        <Line end="ZIP">
          <FileArchive size={18} className="flex-none text-canard" aria-hidden /> Dossier complet
        </Line>
        <Line end="Lecture seule">
          <Lock size={18} className="flex-none text-canard" aria-hidden /> Exercice 2026
        </Line>
        <Line end="Repris">
          <Repeat2 size={18} className="flex-none text-canard" aria-hidden /> Exercice 2027
        </Line>
      </ul>
    ),
  },
];

export function Journey() {
  const [at, setAt] = useState(1);
  const step = STEPS[at]!;
  return (
    <div className="mt-10">
      <div role="group" aria-label="Étapes d'une mission" className="grid grid-cols-5">
        {STEPS.map((s, i) => (
          <button
            key={s.name}
            type="button"
            aria-pressed={i === at}
            onClick={() => setAt(i)}
            className="group relative pt-7 text-center text-[13px] sm:text-base"
          >
            <span
              aria-hidden
              className={`absolute top-2 right-0 left-0 h-0.5 transition-colors duration-500 ${i <= at ? 'bg-canard' : 'bg-trait'}`}
            />
            <span
              aria-hidden
              className={`absolute top-2 left-1/2 size-4 -translate-x-1/2 -translate-y-[7px] rounded-full border-2 transition-all duration-500 ${i === at ? 'scale-125 border-canard bg-moutarde' : i < at ? 'border-canard bg-canard' : 'border-trait bg-white group-hover:border-canard'}`}
            />
            <span className={i === at ? 'font-semibold text-canard-fonce' : 'text-gris'}>
              {s.name}
            </span>
          </button>
        ))}
      </div>
      <div
        key={at}
        aria-live="polite"
        className="entree mt-10 grid items-center gap-8 lg:min-h-[21rem] lg:grid-cols-2 lg:gap-16"
      >
        <div>
          <h3 className="text-2xl leading-tight font-semibold text-balance text-canard-fonce sm:text-3xl">
            {step.title}
          </h3>
          <p className="mt-4 max-w-prose leading-relaxed text-gris">{step.text}</p>
        </div>
        <div className="verre-clair rounded-3xl p-6 text-[15px] sm:p-8">{step.view}</div>
      </div>
    </div>
  );
}
