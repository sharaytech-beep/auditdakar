'use client';
import { COUNTRIES } from '@audit/shared';
import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { AuthFrame } from '@/components/auth-frame';
import { useLoginOptions } from '@/components/demo';
import { Form } from '@/components/ui';
import { post } from '@/lib/api';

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

export default function SignupPage() {
  const token = useToken();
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
        description="Votre adresse est confirmée. Vous serez l'administrateur de votre cabinet."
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
          submit="Ouvrir mon cabinet"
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
      description="Votre espace est séparé de celui des autres cabinets. Vous inviterez ensuite votre équipe."
    >
      <Form
        key="demande"
        initial={{ country: 'SN' }}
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
        ]}
        submit="Recevoir le lien de confirmation"
        onSubmit={async (v) => {
          await post('/auth/signup', v);
          setSentTo(String(v.email));
        }}
      />
      {login}
    </AuthFrame>
  );
}
