'use client';
import { can, canInMission, type GlobalRole, type MissionRole } from '@audit/shared';
import { BadgeCheck, ClipboardList, Eye, Lock, PenLine, UsersRound } from 'lucide-react';
import { useState } from 'react';

const PEOPLE: {
  role: GlobalRole;
  inMission: MissionRole | null;
  icon: typeof Eye;
  name: string;
  who: string;
  text: string;
  visa: string | null;
}[] = [
  {
    role: 'AUDITEUR',
    inMission: 'AUDITEUR',
    icon: PenLine,
    name: 'Auditeur',
    who: 'Ibrahima, auditeur',
    text: 'Documente les feuilles et joint les pièces.',
    visa: 'Pose le premier',
  },
  {
    role: 'CHEF_MISSION',
    inMission: 'CHEF_MISSION',
    icon: ClipboardList,
    name: 'Chef de mission',
    who: 'Fatou, chef de mission',
    text: "Suit l'avancement, relit et ouvre les notes.",
    visa: 'Pose le deuxième',
  },
  {
    role: 'REVISEUR_INDEPENDANT',
    inMission: 'EQCR',
    icon: Eye,
    name: 'Réviseur indépendant',
    who: 'Mariama, réviseur indépendant',
    text: "Porte un second regard sur les missions qui l'exigent.",
    visa: "Pose le sien avant l'associé",
  },
  {
    role: 'ASSOCIE',
    inMission: 'ASSOCIE',
    icon: BadgeCheck,
    name: 'Associé signataire',
    who: 'Moussa, associé signataire',
    text: 'Voit toutes les missions et signe en dernier.',
    visa: 'Pose le dernier et verrouille',
  },
  {
    role: 'ADMIN_CABINET',
    inMission: null,
    icon: UsersRound,
    name: 'Administrateur',
    who: 'Awa, administratrice du cabinet',
    text: 'Gère les comptes, sans accès aux dossiers.',
    visa: null,
  },
];
/** Ce que chacun peut faire vient de la matrice des droits de l'application, pas d'un texte à part. */
const access = (p: (typeof PEOPLE)[number]): [string, string | null][] => [
  [
    'Missions du cabinet',
    can(p.role, 'missions.readAll') ? 'Toutes' : p.inMission && 'Les siennes seulement',
  ],
  [
    'Feuilles et pièces',
    canInMission(p.inMission, 'worksheet.write')
      ? 'Lit et complète'
      : canInMission(p.inMission, 'mission.read')
        ? 'Lit'
        : null,
  ],
  [
    'Notes de revue',
    canInMission(p.inMission, 'note.create')
      ? 'Ouvre et répond'
      : canInMission(p.inMission, 'note.reply')
        ? 'Répond'
        : null,
  ],
  ['Visa', p.visa],
  ['Clôture du dossier', canInMission(p.inMission, 'mission.close') ? 'Clôture et archive' : null],
  ["Piste d'audit du cabinet", can(p.role, 'audit.read') ? 'Consulte' : null],
  ['Comptes des collaborateurs', can(p.role, 'users.manage') ? 'Invite, modifie, suspend' : null],
];

/** Le même dossier vu par chacun : ce qui ne le regarde pas est caviardé. */
export function RoleView() {
  const [at, setAt] = useState(0);
  const person = PEOPLE[at]!;
  return (
    <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-8 lg:mt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-16">
      <ul className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 lg:mx-0 lg:block lg:space-y-1 lg:overflow-visible lg:p-0">
        {PEOPLE.map((p, i) => (
          <li key={p.role} className="flex-none">
            <button
              type="button"
              aria-pressed={i === at}
              onClick={() => setAt(i)}
              className={`group flex w-full items-center gap-4 rounded-full border px-4 py-2 text-left transition-[color,background-color,border-color,padding] duration-200 lg:hover:pl-6 lg:rounded-2xl lg:border-transparent lg:px-4 lg:py-3.5 ${i === at ? 'border-canard bg-canard text-white' : 'border-trait bg-white hover:border-moutarde'}`}
            >
              <span
                className={`hidden size-11 flex-none items-center transition-colors justify-center rounded-full lg:flex ${i === at ? 'bg-moutarde text-canard-nuit' : 'bg-canard-clair text-canard group-hover:bg-moutarde-clair group-hover:text-moutarde-fonce'}`}
              >
                <p.icon size={21} strokeWidth={1.8} aria-hidden />
              </span>
              <span>
                <span
                  className={`block text-[15px] font-semibold whitespace-nowrap lg:text-lg ${i === at ? '' : 'text-canard-fonce'}`}
                >
                  {p.name}
                </span>
                <span
                  className={`hidden text-sm leading-snug lg:block ${i === at ? 'text-white/85' : 'text-gris'}`}
                >
                  {p.text}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="relative" aria-live="polite">
        <div aria-hidden className="feuille absolute inset-0 rotate-[1.8deg]" />
        <section className="feuille relative h-full p-6 sm:p-9">
          <p className="text-sm text-gris">Dossier Teranga (fictif), exercice 2026</p>
          <h3 className="mt-0.5 text-xl font-semibold text-canard-fonce">Vu par {person.who}</h3>
          <dl key={person.role} className="mt-6 text-[15px]">
            {access(person).map(([label, value], i) => (
              <div
                key={label}
                className="grid min-h-12 items-center gap-x-6 gap-y-1 border-t border-trait py-2.5 sm:grid-cols-2"
              >
                <dt className={value ? 'font-medium' : 'text-gris'}>{label}</dt>
                <dd className="font-semibold text-canard">
                  {value ?? (
                    <span
                      className="caviar flex h-6 items-center rounded-[3px] bg-canard-nuit px-2 text-white/70"
                      style={{
                        width: `${[72, 88, 64, 80][i % 4]}%`,
                        animationDelay: `${i * 55}ms`,
                      }}
                    >
                      <Lock size={12} aria-hidden />
                      <span className="sr-only">Pas d&apos;accès</span>
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
