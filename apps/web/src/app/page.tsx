import { ArrowDown, ArrowRight, FileLock2, KeyRound, Link2, Split } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DemoLink } from '@/components/demo';
import { Journey } from '@/components/journey';
import { Logo } from '@/components/logo';
import { Lueurs } from '@/components/scene';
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

export default function Home() {
  return (
    <div className="bg-white text-base">
      <div className="scene text-white">
        <Lueurs />
        <header className="sticky top-3 z-20 mx-auto max-w-[1240px] px-4">
          <div className="verre flex items-center justify-between gap-4 rounded-full py-2 pr-2 pl-5">
            <Link href="/" className="flex items-center gap-2 font-semibold">
              <Logo className="size-8" />
              <span>
                Plateforme <span className="hidden sm:inline">d&apos;audit</span>
              </span>
            </Link>
            <nav aria-label="Sections" className="hidden gap-7 text-sm md:flex">
              {[
                ['#parcours', 'Une mission'],
                ['#securite', 'Confidentialité'],
                ['#roles', 'Votre équipe'],
              ].map(([href, l]) => (
                <a key={href} href={href} className="souligne">
                  {l}
                </a>
              ))}
            </nav>
            <Link href="/connexion" className="bouton-clair min-h-10 px-5 text-sm">
              Se connecter
            </Link>
          </div>
        </header>
        <main className="relative mx-auto grid max-w-[1240px] items-center gap-12 px-5 pt-14 pb-20 lg:min-h-[calc(100vh-5rem)] lg:grid-cols-[1fr_1.08fr] lg:gap-16 lg:pt-8">
          <div className="entree">
            <h1 className="text-[clamp(2.2rem,4.4vw,3.6rem)] leading-[1.08] font-semibold tracking-[-0.02em] text-balance">
              Vos dossiers d&apos;audit, du mandat au rapport
            </h1>
            <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-white/85">
              La plateforme des cabinets d&apos;expertise comptable et de commissariat aux comptes
              de l&apos;espace OHADA, selon le SYSCOHADA révisé.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
              <Link href="/connexion" className="bouton-clair px-7">
                Ouvrir mes dossiers <ArrowRight size={18} aria-hidden />
              </Link>
              <DemoLink className="bouton-verre" />
              <a href="#parcours" className="souligne flex min-h-11 items-center gap-2">
                Voir une mission <ArrowDown size={17} aria-hidden />
              </a>
            </div>
          </div>
          <div className="entree [animation-delay:120ms]">
            <VisaDemo />
          </div>
        </main>
      </div>

      <section id="parcours" className="scroll-mt-20 overflow-hidden px-5 py-20 lg:py-28">
        <div className="mx-auto max-w-[1240px]">
          <h2 className="revele max-w-3xl text-3xl leading-tight font-semibold text-balance text-canard-fonce sm:text-[2.6rem]">
            Une mission entière, sans changer d&apos;outil
          </h2>
          <Journey />
        </div>
      </section>

      <section id="securite" className="scene scroll-mt-0 px-5 py-20 text-white lg:py-28">
        <Lueurs />
        <div className="relative mx-auto grid max-w-[1240px] gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <h2 className="revele text-3xl leading-tight font-semibold text-balance sm:text-[2.6rem]">
              Le secret professionnel, tenu par la technique
            </h2>
            <p className="mt-5 max-w-md leading-relaxed text-white/85">
              Conçue pour être hébergée à Dakar ou dans les locaux de votre cabinet.
            </p>
          </div>
          <ul className="border-t border-white/20">
            {SAFETY.map(({ icon: Icon, title, text }) => (
              <li key={title} className="revele flex gap-5 border-b border-white/20 py-7">
                <Icon size={28} strokeWidth={1.6} className="mt-0.5 flex-none" aria-hidden />
                <div>
                  <h3 className="text-xl font-semibold">{title}</h3>
                  <p className="mt-1.5 max-w-prose leading-relaxed text-white/80">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="roles" className="scroll-mt-20 px-5 py-20 lg:py-28">
        <div className="mx-auto max-w-[1240px]">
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

      <footer className="scene px-5 py-16 text-white">
        <Lueurs />
        <div className="relative mx-auto flex max-w-[1240px] flex-wrap items-end justify-between gap-8">
          <div>
            <p className="max-w-xl text-3xl leading-tight font-semibold text-balance">
              Votre prochain dossier vous attend.
            </p>
            <p className="mt-4 text-sm text-white/75">
              Accès réservé aux collaborateurs invités par leur cabinet.
            </p>
          </div>
          <Link href="/connexion" className="bouton-clair px-7">
            Se connecter <ArrowRight size={18} aria-hidden />
          </Link>
        </div>
      </footer>
    </div>
  );
}
