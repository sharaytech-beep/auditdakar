import { ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';

export const AuthFrame = ({ title, children }: { title: string; children: ReactNode }) => (
  <main className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
    <div className="hidden flex-col justify-between bg-canard-fonce p-12 text-white lg:flex">
      <p className="flex items-center gap-2 text-lg font-semibold">
        <ShieldCheck aria-hidden /> Plateforme d&apos;audit
      </p>
      <div>
        <div aria-hidden className="mb-5 h-1 w-10 bg-moutarde" />
        <p className="max-w-md text-3xl leading-snug font-semibold">
          Vos dossiers d&apos;audit, du mandat au rapport.
        </p>
        <p className="mt-4 max-w-md text-white/75">
          Référentiel SYSCOHADA révisé, revue hiérarchique, visas électroniques et piste
          d&apos;audit inaltérable.
        </p>
      </div>
      <p className="text-xs text-white/60">
        Accès réservé aux collaborateurs autorisés. Toute connexion est journalisée.
      </p>
    </div>
    <div className="flex items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-lg border border-trait bg-white p-7">
        <h1 className="mb-5 text-lg font-semibold text-canard-fonce">{title}</h1>
        {children}
      </div>
    </div>
  </main>
);
