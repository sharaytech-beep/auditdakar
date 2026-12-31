import { ArrowLeft, Check } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from './logo';

const LINES = [
  ['521', 'Banques locales', '48 250 000', '41 900 000'],
  ['571', 'Caisse', '1 240 000', '1 310 000'],
  ['411', 'Clients', '22 600 000', '19 850 000'],
  ['401', 'Fournisseurs', '17 380 000', '18 120 000'],
  ['601', 'Achats', '96 400 000', '88 750 000'],
];

/** Une feuille de travail et son cachet : le geste central du métier, en décor. */
const Desk = () => (
  <div aria-hidden className="bureau relative hidden overflow-hidden lg:block">
    <div className="absolute top-1/2 right-[16%] w-[37rem] -translate-y-1/2">
      <div className="feuille absolute inset-0 rotate-[7deg]" />
      <div className="feuille absolute inset-0 rotate-[1.5deg]" />
      <div className="feuille entree relative -rotate-[4deg] p-10">
        <p className="text-xl font-semibold text-canard-fonce">Feuille de travail</p>
        <p className="mt-1 text-sm text-gris">Société fictive, exercice 2026</p>
        <table className="mt-8 w-full text-sm tabular-nums">
          <tbody>
            {LINES.map(([code, label, n, p], i) => (
              <tr
                key={code}
                className="ligne border-t border-trait"
                style={{ animationDelay: `${300 + i * 90}ms`, animationFillMode: 'backwards' }}
              >
                <td className="py-3 pr-4 text-gris">{code}</td>
                <td className="py-3">{label}</td>
                <td className="py-3 text-right font-medium">{n}</td>
                <td className="py-3 pl-6 text-right text-gris">{p}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="h-32 border-t border-trait" />
        <svg viewBox="0 0 200 200" className="cachet absolute right-10 -bottom-6 size-52">
          <defs>
            <path id="tour" d="M100 100m-72 0a72 72 0 1 1 144 0a72 72 0 1 1-144 0" />
          </defs>
          <g fill="none" stroke="currentColor">
            <circle cx="100" cy="100" r="95" strokeWidth="4" />
            <circle cx="100" cy="100" r="60" strokeWidth="1.5" />
            <path
              d="m74 102 18 19 36-42"
              stroke="#d4a017"
              strokeWidth="13"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
          <text fill="currentColor" fontSize="15.5" fontWeight="600" letterSpacing="2">
            <textPath href="#tour" textLength="440">
              FEUILLE VISÉE • FEUILLE VERROUILLÉE •
            </textPath>
          </text>
        </svg>
      </div>
    </div>
  </div>
);

const PROOFS = ['Mot de passe', 'Code'];
/** Deux preuves pour entrer, posées l'une après l'autre comme les visas d'une feuille. */
const Proofs = ({ done }: { done: number }) => (
  <ol className="mb-9 flex items-center gap-3 text-xs font-medium">
    {PROOFS.map((label, i) => (
      <li
        key={label}
        aria-current={i === done ? 'step' : undefined}
        className={`flex items-center gap-2 ${i <= done ? 'text-canard-fonce' : 'text-gris'}`}
      >
        {i > 0 && (
          <span className="mr-1 h-px w-8 overflow-hidden bg-trait">
            <span className={`block h-full bg-canard ${done ? 'jauge' : 'w-0'}`} />
          </span>
        )}
        <span
          className={`flex size-7 items-center justify-center rounded-full border-[1.5px] ${i < done ? 'tampon border-canard bg-canard text-white' : i === done ? 'border-canard' : 'border-dashed border-gris/50'}`}
        >
          {i < done && <Check size={15} strokeWidth={3} aria-hidden />}
        </span>
        {label}
        {i < done && <span className="sr-only"> : vérifié</span>}
      </li>
    ))}
  </ol>
);

/** Cadre des écrans de connexion : le formulaire posé sur du blanc, sans boîte. */
export const AuthFrame = ({
  title,
  description,
  children,
  proofs,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** Nombre de preuves déjà données ; absent quand l'écran ne fait pas partie de la connexion. */
  proofs?: number;
}) => (
  <main className="min-h-dvh bg-white lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(30rem,0.85fr)]">
    <Desk />
    <div className="flex min-h-dvh flex-col px-6 py-6 sm:px-12 lg:px-16 lg:py-9">
      <header className="flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3 font-semibold text-canard-fonce">
          <Logo className="size-9" /> Plateforme d&apos;audit
        </Link>
        <Link
          href="/"
          className="flex items-center gap-1.5 text-xs font-medium text-gris hover:text-canard"
        >
          <ArrowLeft size={14} aria-hidden /> Accueil
        </Link>
      </header>
      <div className="flex flex-1 items-start pt-12 pb-8 sm:items-center sm:pt-8">
        <div key={title} className="connexion entree mx-auto w-full max-w-[25rem] text-sm">
          {proofs !== undefined && <Proofs done={proofs} />}
          <h1 className="text-[2rem] leading-tight font-semibold tracking-tight text-canard-fonce sm:text-[2.35rem]">
            {title}
          </h1>
          {description && (
            <p className="mt-2.5 text-[0.95rem] leading-relaxed text-gris">{description}</p>
          )}
          <div className="mt-8">{children}</div>
        </div>
      </div>
      <p className="text-xs text-gris">
        Accès réservé aux collaborateurs autorisés. Toute connexion est journalisée.
      </p>
    </div>
  </main>
);
