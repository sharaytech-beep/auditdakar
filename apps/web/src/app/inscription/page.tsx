'use client';
import { COUNTRIES, TRIAL_DAYS } from '@audit/shared';
import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { AuthFrame } from '@/components/auth-frame';
import { useLoginOptions } from '@/components/demo';
import { Form } from '@/components/ui';
import { post, useApi } from '@/lib/api';
import type { Plan } from '@/lib/types';

const onHash = (f: () => void) => {
  window.addEventListener('hashchange', f);
  return () => window.removeEventListener('hashchange', f);
};
/** Jeton du lien reçu par e-mail, placé après « # » : il n'est jamais envoyé au serveur par la navigation. */
const useToken = () =>
  useSyncExternalStore(
    onHash,
    () => window.location.hash.slice(1),
    () => '',
  );

const usePlan = () =>
  useSyncExternalStore(
    onHash,
    () => new URLSearchParams(window.location.search).get('formule'),
    () => null,
  );

export default function SignupPage() {
  const token = useToken();
  const wanted = usePlan();
  const plan = useApi<Plan[]>(wanted ? '/plans' : null).data?.find((p) => p.id === wanted);
  const options = useLoginOptions();
  const [sentTo, setSentTo] = useState('');
  const login = (
    <p className="mt-6 border-t border-trait pt-4 text-gris">
      Votre cabinet est déjà inscrit ?{' '}
      <Link href="/connexion" className="font-medium text-canard hover:underline">
        Se connecter
      </Link>
    </p>
  );
  if (options && !options.signup)
    return (
      <AuthFrame
        title="Inscription fermée"
        description="Les cabinets ne peuvent pas s'inscrire eux-mêmes sur cette installation."
      >
        {login}
      </AuthFrame>
    );
  if (token)
    return (
      <AuthFrame
        title="Créez votre accès"
        description="Votre adresse est confirmée. Connectez-vous ensuite pour compléter le dossier de votre cabinet."
      >
        <Form
          key="confirmation"
          fields={[
            { name: 'fullName', label: 'Nom complet', required: true, max: 120 },
            {
              name: 'newPassword',
              label: 'Mot de passe',
              type: 'password',
              required: true,
              hint: '12 caractères au minimum. Si vous avez déjà un compte, saisissez son mot de passe actuel.',
            },
          ]}
          submit="Créer mon accès"
          onSubmit={async (v) => {
            await post('/auth/signup/confirm', {
              token,
              fullName: v.fullName,
              password: v.newPassword,
            });
            window.location.assign('/connexion');
          }}
        />
      </AuthFrame>
    );
  if (sentTo)
    return (
      <AuthFrame
        title="Confirmez votre e-mail"
        description={
          <>
            Nous avons envoyé un lien à <strong className="font-medium text-encre">{sentTo}</strong>
            . Il est valable 24 heures. Votre cabinet sera créé quand vous l&apos;ouvrirez.
          </>
        }
      >
        <button
          type="button"
          className="font-medium text-canard hover:underline"
          onClick={() => setSentTo('')}
        >
          Corriger l&apos;adresse ou recommencer
        </button>
      </AuthFrame>
    );
  return (
    <AuthFrame
      title="Inscrire votre cabinet"
      description={`${plan ? `Formule choisie : ${plan.name}. ` : ''}Nous vérifions chaque cabinet avant de l'activer. L'essai de ${TRIAL_DAYS} jours commence à l'activation.`}
    >
      {options?.signupNotice && (
        <p
          role="note"
          className="mb-6 rounded-lg border border-moutarde bg-moutarde-clair px-4 py-3 leading-relaxed"
        >
          {options.signupNotice}
        </p>
      )}
      <Form
        key="demande"
        initial={{ country: 'SN', partner: 'oui' }}
        fields={[
          { name: 'name', label: 'Raison sociale du cabinet', required: true, max: 160 },
          {
            name: 'orderNumber',
            label: "Numéro d'inscription à l'Ordre",
            required: true,
            half: true,
            max: 60,
          },
          {
            name: 'country',
            label: 'Pays',
            type: 'select',
            required: true,
            half: true,
            options: Object.entries(COUNTRIES),
          },
          {
            name: 'email',
            label: 'Votre adresse e-mail professionnelle',
            type: 'email',
            required: true,
          },
          {
            name: 'partner',
            label: 'Votre fonction',
            type: 'select',
            required: true,
            options: [
              ['oui', 'Associé signataire'],
              ['non', 'Administrateur, sans accès aux dossiers'],
            ],
            hint: "L'associé signataire gère les comptes et travaille sur les dossiers.",
          },
        ]}
        submit="Recevoir le lien de confirmation"
        onSubmit={async (v) => {
          await post('/auth/signup', {
            ...v,
            partner: v.partner === 'oui',
            planId: plan?.id ?? null,
          });
          setSentTo(String(v.email));
        }}
      />
      {login}
    </AuthFrame>
  );
}
