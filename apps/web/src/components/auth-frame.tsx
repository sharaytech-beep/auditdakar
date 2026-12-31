import { ArrowLeft, Check, FileCheck2, Lock, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from './logo';
import { Lueurs } from './scene';

const LINES = [
  ['521', 'Banques locales', '48 250 000', 92],
  ['571', 'Caisse', '1 240 000', 34],
  ['411', 'Clients', '22 600 000', 68],
] as const;
const VISAS = ['Auditeur', 'Chef de mission', 'Associé'];

/** Une feuille de travail qui se remplit puis se verrouille : l'application en une image (décorative). */
const SheetPreview = () => (
  <div aria-hidden className="entree relative mx-auto w-full max-w-[27rem] [animation-delay:150ms]">
    <div className="rounded-3xl bg-white p-6 text-encre shadow-2xl shadow-canard-nuit/50">
      <p className="text-base font-semibold text-canard-fonce">Trésorerie</p>
      <p className="text-xs text-gris">Exercice 2026, société fictive</p>
      <ul className="mt-5 space-y-3.5">
        {LINES.map(([code, label, value, width], i) => (
          <li key={code} className="text-xs">
            <span className="flex justify-between">
              <span>
                <span className="mr-2 text-gris">{code}</span>
                {label}
              </span>
              <span className="font-medium tabular-nums">{value}</span>
            </span>
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-canard-clair">
              <span
                className="jauge block h-full rounded-full bg-canard"
                style={{ width: `${width}%`, animationDelay: `${500 + i * 130}ms` }}
              />
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-6 grid grid-cols-3 gap-2">
        {VISAS.map((role, i) => (
          <div key={role} className="rounded-xl bg-fond px-2 py-3 text-center">
            <span
              className="tampon mx-auto flex size-8 items-center justify-center rounded-full bg-canard text-white"
              style={{ animationDelay: `${1100 + i * 380}ms`, animationFillMode: 'backwards' }}
            >
              <Check size={16} strokeWidth={3} />
            </span>
            <span className="mt-1.5 block text-[11px] text-gris">{role}</span>
          </div>
        ))}
      </div>
    </div>
    <div className="flotte absolute -top-6 -right-7 flex items-center gap-2.5 rounded-2xl bg-white px-4 py-3 text-xs text-encre shadow-xl shadow-canard-nuit/40">
      <FileCheck2 size={20} className="text-canard" />
      <span>
        <b className="block font-semibold">Pièce contrôlée</b>
        <span className="text-gris">Relevé bancaire</span>
      </span>
    </div>
    <div className="flotte absolute -bottom-7 -left-7 flex items-center gap-2.5 rounded-2xl bg-white px-4 py-3 text-xs text-encre shadow-xl shadow-canard-nuit/40 [animation-delay:-3s]">
      <Lock size={19} className="text-moutarde" />
      <span>
        <b className="block font-semibold">Feuille verrouillée</b>
        <span className="text-gris">Dernier visa posé</span>
      </span>
    </div>
  </div>
);

/** Cadre des écrans de connexion : un panneau canard, et surtout du blanc autour du formulaire. */
export const AuthFrame = ({
  title,
  description,
  children,
  wide,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) => (
  <main className="min-h-dvh bg-white lg:grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1fr)] lg:p-3">
    <div className="scene flex flex-col justify-between gap-10 px-5 pt-6 pb-20 text-white lg:sticky lg:top-3 lg:h-[calc(100dvh-1.5rem)] lg:rounded-[1.75rem] lg:px-12 lg:py-10">
      <Lueurs />
      <Link href="/" className="flex w-fit items-center gap-3 text-lg font-semibold">
        <Logo className="size-10" /> Plateforme d&apos;audit
      </Link>
      <div className="hidden px-4 [@media(min-width:1024px)_and_(min-height:740px)]:block">
        <SheetPreview />
      </div>
      <div className="entree hidden lg:block">
        <p className="max-w-lg text-[2.1rem] leading-[1.15] font-semibold text-balance">
          Vos dossiers d&apos;audit, du mandat au rapport.
        </p>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-white/80">
          Référentiel SYSCOHADA révisé, visas électroniques et piste d&apos;audit inaltérable.
        </p>
      </div>
    </div>
    <div className="relative -mt-12 flex flex-col px-4 pb-6 lg:mt-0 lg:px-10">
      <div className="flex flex-1 items-start justify-center lg:items-center lg:py-8">
        <div
          key={title}
          className={`connexion entree w-full rounded-[1.75rem] bg-white p-6 text-sm sm:p-9 ${wide ? 'max-w-xl' : 'max-w-[27.5rem]'}`}
        >
          <Logo className="mb-6 hidden size-12 lg:block" />
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight text-canard-fonce sm:text-[2rem]">
            {title}
          </h1>
          {description && (
            <p className="mt-2 text-[0.95rem] leading-relaxed text-gris">{description}</p>
          )}
          <div className="mt-7">{children}</div>
        </div>
      </div>
      <footer className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-6 text-xs text-gris">
        <Link href="/" className="inline-flex items-center gap-1.5 font-medium text-canard">
          <ArrowLeft size={14} aria-hidden /> Retour à l&apos;accueil
        </Link>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck size={14} aria-hidden /> Toute connexion est journalisée
        </span>
      </footer>
    </div>
  </main>
);
