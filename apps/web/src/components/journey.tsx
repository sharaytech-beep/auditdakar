'use client';
import { Check, FileArchive, FileText, Lock, MessageSquare, Repeat2 } from 'lucide-react';
import { useRef, type ReactNode } from 'react';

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

/** Un classeur : les dossiers s'empilent au défilement, leurs onglets restent visibles. */
export function Journey() {
  const list = useRef<HTMLOListElement>(null);
  const open = (i: number) => {
    const el = list.current!;
    const first = el.firstElementChild as HTMLElement;
    const { position, top } = getComputedStyle(first);
    if (position !== 'sticky') return el.children[i]!.scrollIntoView();
    // Une fois collé en haut, un dossier ne dit plus où il était : sa place se calcule (hauteurs égales).
    const step = first.offsetHeight + parseFloat(getComputedStyle(el).rowGap);
    scrollTo({ top: el.getBoundingClientRect().top + scrollY - parseFloat(top) + i * step });
  };
  return (
    <ol ref={list} className="mt-12 grid auto-rows-fr gap-16">
      {STEPS.map((s, i) => (
        <li key={s.name} className="dossier scroll-mt-24 pt-12">
          <button
            type="button"
            onClick={() => open(i)}
            style={{ left: `${i * 20}%` }}
            className="onglet absolute top-0 z-10 h-[3.05rem] w-1/5 rounded-t-xl text-[13px] font-semibold text-canard-fonce sm:text-base"
          >
            {s.name}
          </button>
          <div
            className={`dossier-corps grid h-full items-center gap-8 p-6 sm:p-10 lg:grid-cols-2 lg:gap-16 lg:p-14 ${i ? 'rounded-tl-2xl' : ''} ${i < 4 ? 'rounded-tr-2xl' : ''}`}
          >
            <div>
              <h3 className="text-2xl leading-tight font-semibold text-balance text-canard-fonce sm:text-[2.1rem]">
                {s.title}
              </h3>
              <p className="mt-4 max-w-prose leading-relaxed text-gris">{s.text}</p>
            </div>
            <div className="feuille p-5 text-[15px] sm:p-8">{s.view}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}
