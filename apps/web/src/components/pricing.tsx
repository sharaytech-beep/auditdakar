'use client';
import { formatAmount, TRIAL_DAYS } from '@audit/shared';
import { ArrowRight, Check } from 'lucide-react';
import Link from 'next/link';
import { useApi } from '@/lib/api';
import { whatsappLink } from '@/lib/help';
import type { Plan } from '@/lib/types';
import { useLoginOptions } from './demo';

const INCLUDED = [
  'Balances, feuilles de travail et feuilles maîtresses A1 à A13',
  "Revue, visas et piste d'audit",
  'Pièces chiffrées, export complet du dossier',
  'Double authentification pour tous',
];

const Price = ({ plan }: { plan: Plan }) => {
  const main = plan.monthlyPrice ?? plan.yearlyPrice;
  if (!main)
    return (
      <p className="mt-6 min-h-[4.5rem] text-2xl font-semibold text-canard-fonce">
        Tarif sur demande
      </p>
    );
  return (
    <p className="mt-6 min-h-[4.5rem] text-canard-fonce">
      <span className="text-[2.1rem] leading-none font-semibold tracking-tight tabular-nums">
        {formatAmount(main)}
      </span>{' '}
      <span className="text-sm text-gris">FCFA par {plan.monthlyPrice ? 'mois' : 'an'}</span>
      {plan.monthlyPrice && plan.yearlyPrice && (
        <span className="mt-2 block text-sm text-gris">
          ou {formatAmount(plan.yearlyPrice)} FCFA par an
        </span>
      )}
    </p>
  );
};

/** Grille tarifaire : mêmes fonctions partout, seul le volume change. Prix et limites viennent de la plateforme. */
export function Pricing() {
  const { data: plans } = useApi<Plan[]>('/plans');
  const options = useLoginOptions();
  const action = (p: Plan) => {
    if (options?.signup && (p.monthlyPrice || p.yearlyPrice || !p.onPremise))
      return (
        <Link href={`/inscription?formule=${p.id}`} className="bouton-trait effet w-full px-4">
          Choisir {p.name} <ArrowRight size={17} aria-hidden />
        </Link>
      );
    if (!options || options.demo) return null;
    return (
      <a
        href={whatsappLink(`Bonjour, je souhaite des informations sur la formule ${p.name}.`)}
        target="_blank"
        rel="noopener noreferrer"
        className="bouton-trait effet w-full px-4"
      >
        Nous contacter <ArrowRight size={17} aria-hidden />
      </a>
    );
  };
  return (
    <section id="tarifs" className="scroll-mt-28 px-5 pb-20 lg:px-8 lg:pb-28">
      <div className="mx-auto max-w-[1216px]">
        <h2 className="max-w-3xl text-3xl leading-[1.14] font-semibold tracking-[-0.02em] text-balance text-canard-fonce sm:text-[2.6rem]">
          Un tarif selon la taille de votre cabinet
        </h2>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-gris">
          {TRIAL_DAYS} jours d&apos;essai gratuit, à partir de l&apos;activation de votre compte.
          Vous ne payez rien avant.
        </p>
        {options?.demo && (
          <p className="mt-4 w-fit rounded-lg border border-moutarde bg-moutarde-clair px-4 py-2 text-sm font-medium">
            Prix fictifs, pour la démonstration seulement.
          </p>
        )}
        <ul className="feuille mt-10 grid min-h-72 divide-y divide-trait !rounded-2xl lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          {plans?.map((p) => (
            <li
              key={p.id}
              className="flex flex-col border-t-4 border-t-transparent p-7 transition-colors duration-200 first:rounded-t-2xl last:rounded-b-2xl hover:border-t-moutarde hover:bg-moutarde-clair/50 lg:p-9 lg:first:rounded-l-2xl lg:first:rounded-tr-none lg:last:rounded-r-2xl lg:last:rounded-bl-none"
            >
              <h3 className="text-xl font-semibold text-canard-fonce">{p.name}</h3>
              <p className="mt-2 leading-relaxed text-gris lg:min-h-[4.9rem]">{p.description}</p>
              <Price plan={p} />
              <dl className="mt-2 mb-8 flex-1 text-[0.95rem]">
                {[
                  ['Collaborateurs', p.maxUsers ?? 'Illimité'],
                  ['Missions par an', p.maxMissions ?? 'Illimité'],
                  ['Installation dans vos locaux', p.onPremise ? 'Possible' : 'Non'],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex justify-between gap-4 border-t border-trait py-2.5"
                  >
                    <dt className="text-gris">{label}</dt>
                    <dd className="font-semibold text-canard-fonce">{value}</dd>
                  </div>
                ))}
              </dl>
              {action(p)}
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-col gap-x-10 gap-y-3 lg:flex-row">
          <p className="flex-none font-semibold text-canard-fonce">Dans toutes les formules</p>
          <ul className="grid flex-1 gap-x-10 gap-y-2 sm:grid-cols-2">
            {INCLUDED.map((t) => (
              <li key={t} className="flex gap-2.5">
                <Check size={19} aria-hidden className="mt-0.5 flex-none text-moutarde-fonce" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
