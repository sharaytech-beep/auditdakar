import { ArrowRight, FileLock2, KeyRound, Link2, Split } from 'lucide-react';
import type { Metadata } from 'next';
import Image, { type StaticImageData } from 'next/image';
import Link from 'next/link';
import balance from '@/assets/accueil-balance.webp';
import piste from '@/assets/accueil-piste.webp';
import tableau from '@/assets/accueil-tableau.webp';
import telephone from '@/assets/accueil-telephone.webp';
import visas from '@/assets/accueil-visas.webp';
import { DemoLink, SignupLink } from '@/components/demo';
import { HelpDock } from '@/components/help-dock';
import { Logo } from '@/components/logo';
import { Pricing } from '@/components/pricing';
import { RoleView } from '@/components/role-view';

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

/** Vrai écran de la démonstration (données fictives). Sur téléphone il garde une taille lisible et se coupe à droite. */
const Screen = ({
  src,
  alt,
  className = '',
}: {
  src: StaticImageData;
  alt: string;
  className?: string;
}) => (
  <div className={`feuille avance overflow-hidden !rounded-xl ${className}`}>
    <Image src={src} alt={alt} unoptimized className="w-[40rem] max-w-none sm:w-full" />
  </div>
);
const H2 =
  'text-3xl leading-[1.14] font-semibold tracking-[-0.02em] text-balance text-canard-fonce sm:text-[2.6rem]';

export default function Home() {
  return (
    <div className="bg-white text-base">
      <header className="fixed inset-x-0 top-3 z-30 px-3">
        <div className="barre-flottante mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 rounded-2xl pr-3 pl-4 lg:pl-5">
          <Link href="/" className="flex items-center gap-3 font-semibold text-canard-fonce">
            <Logo className="size-9" />
            <span>
              Plateforme <span className="hidden sm:inline">d&apos;audit</span>
            </span>
          </Link>
          <nav
            aria-label="Sections"
            className="hidden gap-8 text-sm font-medium whitespace-nowrap lg:flex"
          >
            {[
              ['#parcours', 'La balance'],
              ['#visa', 'Les visas'],
              ['#securite', 'Confidentialité'],
              ['#roles', 'Votre équipe'],
              ['#tarifs', 'Tarifs'],
            ].map(([href, l]) => (
              <a key={href} href={href} className="souligne hover:text-canard">
                {l}
              </a>
            ))}
          </nav>
          <Link href="/connexion" className="bouton-plein effet min-h-10 px-5 text-sm">
            Se connecter
          </Link>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-[34%] bg-moutarde-clair" />
          <div className="relative mx-auto max-w-[1280px] px-5 pt-28 lg:px-8 lg:pt-36">
            <div className="grid items-end gap-6 lg:grid-cols-[1.3fr_1fr] lg:gap-14">
              <h1 className="text-[min(2.5rem,10vw)] leading-[1.08] font-semibold tracking-[-0.025em] text-balance text-canard-fonce sm:text-[clamp(2.6rem,4.5vw,3.9rem)]">
                Toutes vos missions d&apos;audit, sur{' '}
                <span className="surligne">un seul écran</span>
              </h1>
              <div>
                <p className="max-w-[32rem] text-lg leading-relaxed text-gris">
                  La plateforme des cabinets d&apos;expertise comptable et de commissariat aux
                  comptes de l&apos;espace OHADA, selon le SYSCOHADA révisé.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link href="/connexion" className="bouton-moutarde effet">
                    Ouvrir mes dossiers <ArrowRight size={18} aria-hidden />
                  </Link>
                  <SignupLink className="bouton-trait effet" />
                  <DemoLink className="bouton-trait effet" />
                </div>
              </div>
            </div>
            <div className="entree relative mt-10 pb-14 lg:mt-14 lg:pb-20">
              <div className="ecran hidden overflow-hidden rounded-2xl bg-white sm:block">
                <Image
                  src={tableau}
                  alt="Tableau de bord : feuilles à viser, échéances et avancement de chaque mission"
                  unoptimized
                  priority
                />
              </div>
              <div className="ecran mx-auto w-[17rem] overflow-hidden rounded-[2.2rem] border-[7px] border-canard-nuit bg-white sm:absolute sm:right-0 sm:bottom-6 sm:w-[21%] sm:max-w-[15rem] sm:rounded-[1.9rem] lg:-right-3 lg:bottom-8">
                <Image
                  src={telephone}
                  alt="Le même tableau de bord sur téléphone"
                  unoptimized
                  priority
                />
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-[1280px] space-y-20 px-5 py-20 lg:space-y-32 lg:px-8 lg:py-32">
          <section
            id="parcours"
            className="grid scroll-mt-28 items-center gap-9 lg:grid-cols-[1fr_1.6fr] lg:gap-20"
          >
            <div>
              <h2 className={H2}>La balance remplit les feuilles</h2>
              <p className="mt-5 text-lg leading-relaxed text-gris">
                Importez votre balance Excel ou CSV. Les comptes se rangent par cycle, l&apos;écart
                avec l&apos;exercice précédent est calculé, et les variations importantes sont
                signalées.
              </p>
            </div>
            <Screen
              src={balance}
              alt="Feuilles maîtresses : comptes, exercices N et N-1, écart en montant et en pourcentage"
              className="revele"
            />
          </section>
          <section
            id="visa"
            className="grid scroll-mt-28 items-center gap-9 lg:grid-cols-[1.6fr_1fr] lg:gap-20"
          >
            <Screen
              src={visas}
              alt="Feuille de travail : visas de l'auditeur et du chef de mission posés, visa de l'associé attendu"
              className="revele order-last lg:order-none"
            />
            <div>
              <h2 className={H2}>Chaque visa est à sa place</h2>
              <p className="mt-5 text-lg leading-relaxed text-gris">
                Auditeur, chef de mission, associé : chacun signe à son tour. Après le dernier visa,
                la feuille est verrouillée. La rouvrir demande une personne habilitée et un motif.
              </p>
            </div>
          </section>
        </div>

        <section
          id="securite"
          className="scroll-mt-16 bg-canard-clair/60 px-5 py-20 lg:px-8 lg:py-28"
        >
          <div className="mx-auto max-w-[1216px]">
            <h2 className={`${H2} max-w-3xl`}>Le secret professionnel, tenu par la technique</h2>
            <Screen
              src={piste}
              alt="Piste d'audit : numéro, date, utilisateur et action de chaque opération"
              className="revele mt-10 max-h-[26rem]"
            />
            <div className="mt-14">
              <ul className="grid gap-x-16 gap-y-10 md:grid-cols-2">
                {SAFETY.map(({ icon: Icon, title, text }) => (
                  <li key={title} className="group flex gap-5">
                    <span className="flex size-12 flex-none items-center justify-center rounded-xl bg-moutarde-clair text-moutarde-fonce ring-1 ring-moutarde/40 transition-colors duration-300 group-hover:bg-moutarde group-hover:text-canard-nuit">
                      <Icon size={24} strokeWidth={1.8} aria-hidden />
                    </span>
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

        <section id="roles" className="scroll-mt-20 overflow-x-clip px-5 py-20 lg:px-8 lg:py-28">
          <div className="mx-auto max-w-[1216px]">
            <h2 className={`${H2} max-w-3xl`}>Chacun voit ce dont il a besoin, rien de plus</h2>
            <RoleView />
          </div>
        </section>
        <Pricing />
      </main>

      <footer className="px-5 pb-10 lg:px-8">
        <div className="mx-auto max-w-[1216px]">
          <div className="flex flex-wrap items-center justify-between gap-8 rounded-2xl bg-canard px-7 py-10 text-white sm:px-12 sm:py-14">
            <div>
              <p className="max-w-xl text-3xl leading-tight font-semibold text-balance">
                Votre prochain dossier vous attend.
              </p>
              <p className="mt-3 text-sm text-white/85">
                Chaque cabinet a son espace séparé et invite lui-même son équipe.
              </p>
            </div>
            <Link href="/connexion" className="bouton-moutarde effet px-7">
              Se connecter <ArrowRight size={18} aria-hidden />
            </Link>
          </div>
          <p className="mt-8 flex items-center gap-2 text-sm text-gris">
            <Logo className="size-6" /> Plateforme d&apos;audit, conçue pour être hébergée à Dakar
            ou dans les locaux de votre cabinet.
          </p>
        </div>
      </footer>
      <HelpDock />
    </div>
  );
}
