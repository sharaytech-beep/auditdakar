import { ArrowRight, FileLock2, KeyRound, Link2, Split } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DemoLink } from '@/components/demo';
import { Journey } from '@/components/journey';
import { Logo } from '@/components/logo';
import { VisaDemo } from '@/components/visa-demo';

export const metadata: Metadata = {
  title: { absolute: "Plateforme d'audit et de commissariat aux comptes" },
  description:
    "Dossiers d'audit SYSCOHADA révisé pour les cabinets de l'espace OHADA : balances, feuilles de travail, revue, visas et piste d'audit.",
};

const SAFETY = [
  {
    icon: Split,
    title: 'Un cabinet ne voit jamais un autre cabinet',
    text: 'La séparation est appliquée par la base de données elle-même, à chaque requête.',
  },
  {
    icon: Link2,
    title: "La piste d'audit ne s'efface pas",
    text: 'Chaque opération sensible est ajoutée à la suite de la précédente. Une ligne modifiée se détecterait.',
  },
  {
    icon: FileLock2,
    title: 'Les pièces restent sous clé',
    text: 'Elles sont chiffrées, analysées par un antivirus, puis ouvertes par un lien qui expire après 15 minutes au plus.',
  },
  {
    icon: KeyRound,
    title: 'Deux preuves pour entrer',
    text: 'Le mot de passe ne suffit pas : un code à usage unique est demandé à chaque connexion.',
  },
];
const ROLES = [
  ['Auditeur', 'Documente les feuilles, joint les pièces et pose le premier visa.'],
  ['Chef de mission', 'Suit l’avancement, relit et ouvre les notes de revue.'],
  ['Associé signataire', 'Voit toutes les missions du cabinet et signe le dernier visa.'],
  ['Réviseur indépendant', 'Porte un second regard sur les missions qui l’exigent.'],
  ['Administrateur', 'Gère les comptes, sans accès au contenu des dossiers.'],
];

const TRAIL = [
  ['09:12', 'Ibrahima a visé la feuille Trésorerie', '7c1e'],
  ['10:05', 'Fatou a ouvert une note de revue', 'e2b7'],
  ['10:31', 'Ibrahima a joint le relevé bancaire', '51d9'],
  ['10:40', 'Fatou a visé la feuille Trésorerie', 'a94f'],
  ['11:05', 'Moussa a visé, la feuille est verrouillée', '3d08'],
];

export default function Home() {
  return (
    <div className="bg-white text-base">
      <header className="sticky top-0 z-20 border-b border-trait/70 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-[4.25rem] max-w-[1280px] items-center justify-between gap-4 px-5 lg:px-8">
          <Link href="/" className="flex items-center gap-3 font-semibold text-canard-fonce">
            <Logo className="size-9" />
            <span>
              Plateforme <span className="hidden sm:inline">d&apos;audit</span>
            </span>
          </Link>
          <nav aria-label="Sections" className="hidden gap-8 text-sm font-medium md:flex">
            {[
              ['#parcours', 'Une mission'],
              ['#securite', 'Confidentialité'],
              ['#roles', 'Votre équipe'],
            ].map(([href, l]) => (
              <a key={href} href={href} className="souligne hover:text-canard">
                {l}
              </a>
            ))}
          </nav>
          <Link href="/connexion" className="bouton-plein min-h-10 px-5 text-sm">
            Se connecter
          </Link>
        </div>
      </header>

      <main>
        <section className="bureau-droit overflow-hidden">
          <div className="mx-auto grid max-w-[1280px] items-center gap-14 px-5 pt-12 pb-20 lg:min-h-[calc(100dvh-4.25rem)] lg:grid-cols-[1fr_1.02fr] lg:gap-20 lg:px-8 lg:pt-6">
            <div className="entree">
              <h1 className="text-[clamp(2.15rem,4vw,3.5rem)] leading-[1.06] font-semibold tracking-[-0.025em] text-balance text-canard-fonce">
                Vos dossiers d&apos;audit, du mandat au rapport
              </h1>
              <p className="mt-6 max-w-[33rem] text-lg leading-relaxed text-gris">
                La plateforme des cabinets d&apos;expertise comptable et de commissariat aux comptes
                de l&apos;espace OHADA, selon le SYSCOHADA révisé.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href="/connexion" className="bouton-plein">
                  Ouvrir mes dossiers <ArrowRight size={18} aria-hidden />
                </Link>
                <DemoLink className="bouton-trait" />
              </div>
            </div>
            <div className="entree mx-auto w-full max-w-[35rem] [animation-delay:120ms] lg:-rotate-1">
              <VisaDemo />
            </div>
          </div>
        </section>

        <section id="parcours" className="scroll-mt-20 overflow-hidden px-5 py-20 lg:px-8 lg:py-28">
          <div className="mx-auto max-w-[1216px]">
            <h2 className="revele max-w-3xl text-3xl leading-tight font-semibold text-balance text-canard-fonce sm:text-[2.6rem]">
              Une mission entière, sans changer d&apos;outil
            </h2>
            <Journey />
          </div>
        </section>

        <section
          id="securite"
          className="scroll-mt-16 bg-canard-clair/60 px-5 py-20 lg:px-8 lg:py-28"
        >
          <div className="mx-auto max-w-[1216px]">
            <h2 className="revele max-w-3xl text-3xl leading-tight font-semibold text-balance text-canard-fonce sm:text-[2.6rem]">
              Le secret professionnel, tenu par la technique
            </h2>
            <div className="mt-12 grid gap-14 lg:grid-cols-[0.95fr_1.05fr] lg:gap-20">
              <figure className="lg:sticky lg:top-28 lg:self-start">
                <ol className="feuille px-6 py-3 text-sm sm:px-8 sm:py-5">
                  {TRAIL.map(([time, text, mark], i) => (
                    <li key={mark} className="relative flex gap-4 py-3.5">
                      {i < TRAIL.length - 1 && (
                        <span
                          aria-hidden
                          className="absolute top-8 -bottom-2 left-[5px] w-0.5 bg-canard/25"
                        />
                      )}
                      <span
                        aria-hidden
                        className={`mt-1 size-3 flex-none rounded-full ${i === TRAIL.length - 1 ? 'bg-moutarde' : 'bg-canard'}`}
                      />
                      <span className="flex-1">
                        <span className="block">{text}</span>
                        <span className="text-xs text-gris tabular-nums">
                          {time}, empreinte {mark}…
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
                <figcaption className="mt-4 text-sm text-gris">
                  Extrait fictif de la piste d&apos;audit : chaque ligne est liée à la précédente.
                </figcaption>
              </figure>
              <ul>
                {SAFETY.map(({ icon: Icon, title, text }) => (
                  <li
                    key={title}
                    className="revele flex gap-5 border-t border-canard/15 py-7 first:border-0 first:pt-0"
                  >
                    <Icon
                      size={26}
                      strokeWidth={1.7}
                      className="mt-1 flex-none text-canard"
                      aria-hidden
                    />
                    <div>
                      <h3 className="text-xl font-semibold text-canard-fonce">{title}</h3>
                      <p className="mt-1.5 max-w-prose leading-relaxed text-gris">{text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="roles" className="scroll-mt-20 px-5 py-20 lg:px-8 lg:py-28">
          <div className="mx-auto max-w-[1216px]">
            <h2 className="revele max-w-3xl text-3xl leading-tight font-semibold text-balance text-canard-fonce sm:text-[2.6rem]">
              Chacun voit ce dont il a besoin, rien de plus
            </h2>
            <dl className="mt-10 border-t border-trait">
              {ROLES.map(([role, text]) => (
                <div
                  key={role}
                  className="role grid gap-1 border-b border-trait py-5 sm:grid-cols-[minmax(0,20rem)_1fr] sm:items-baseline sm:gap-8"
                >
                  <dt className="text-xl font-semibold text-canard-fonce">{role}</dt>
                  <dd className="leading-relaxed text-gris">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <footer className="px-5 pb-10 lg:px-8">
        <div className="mx-auto max-w-[1216px]">
          <div className="flex flex-wrap items-center justify-between gap-8 rounded-2xl bg-canard px-7 py-10 text-white sm:px-12 sm:py-14">
            <div>
              <p className="max-w-xl text-3xl leading-tight font-semibold text-balance">
                Votre prochain dossier vous attend.
              </p>
              <p className="mt-3 text-sm text-white/85">
                Accès réservé aux collaborateurs invités par leur cabinet.
              </p>
            </div>
            <Link href="/connexion" className="bouton-clair px-7">
              Se connecter <ArrowRight size={18} aria-hidden />
            </Link>
          </div>
          <p className="mt-8 flex items-center gap-2 text-sm text-gris">
            <Logo className="size-6" /> Plateforme d&apos;audit, conçue pour être hébergée à Dakar
            ou dans les locaux de votre cabinet.
          </p>
        </div>
      </footer>
    </div>
  );
}
