'use client';
import { useState } from 'react';
import { AuthFrame } from '@/components/auth-frame';
import { CodeForm } from '@/components/code-form';
import { DemoLink, DemoProfiles, SignupLink, useLoginOptions } from '@/components/demo';
import { BackupCodes, TotpSetup } from '@/components/two-factor';
import { Button, Form, notify, useAction } from '@/components/ui';
import { api, post } from '@/lib/api';
import type { Me } from '@/lib/types';

type Method = 'totp' | 'email' | 'backup';
type Step =
  | { name: 'login' }
  | { name: 'factor' | 'enroll'; methods: Method[] }
  | { name: 'codes'; codes: string[] };
const LABELS: Record<Method, string> = {
  totp: 'Application Authenticator',
  email: 'Code par e-mail',
  backup: 'Code de secours',
};

const masked = (email: string) => email.replace(/^(.{1,2}).*(?=@)/, '$1***');

async function enter() {
  const me = await api<Me>('/auth/me');
  window.location.assign(
    me.mustChangePassword
      ? '/compte'
      : me.isPlatformAdmin && !me.cabinetId
        ? '/plateforme'
        : me.cabinetId
          ? me.cabinetStatus !== 'ACTIF'
            ? '/activation'
            : me.role === 'ADMIN_CABINET'
              ? '/utilisateurs'
              : me.role === 'ASSOCIE'
                ? '/tableau'
                : '/missions'
          : '/compte',
  );
}

export default function LoginPage() {
  const [step, setStep] = useState<Step>({ name: 'login' });
  const [method, setMethod] = useState<Method>('totp');
  const [app, setApp] = useState(false);
  const options = useLoginOptions();
  const [email, setEmail] = useState('');
  const [mail, setMail] = useState<'envoi' | 'parti' | 'echec'>('envoi');
  const { run } = useAction();
  const sendCode = () =>
    run(async () => {
      setMail('envoi');
      try {
        await post('/auth/2fa/email');
        setMail('parti');
      } catch (e) {
        setMail('echec');
        throw e;
      }
    });
  const verify = async (code: string, m: Method) => {
    const r = await post<{ backupCodes?: string[] }>('/auth/2fa/verify', { method: m, code });
    if (r.backupCodes) setStep({ name: 'codes', codes: r.backupCodes });
    else await enter();
  };
  const emailForm = (
    <CodeForm
      key={mail === 'echec' ? 'echec' : 'envoi'}
      label="Code à 6 chiffres reçu par e-mail"
      resendNow={mail === 'echec'}
      onSubmit={(code) => verify(code, 'email')}
      onResend={async () => {
        await post('/auth/2fa/email');
        setMail('parti');
      }}
    />
  );
  const sent =
    mail === 'envoi' ? (
      'Envoi du code en cours…'
    ) : mail === 'echec' ? (
      "Le code n'a pas pu partir. Demandez-en un nouveau dans un instant."
    ) : (
      <>
        Nous avons envoyé un code à{' '}
        <strong className="font-medium text-encre">{masked(email)}</strong>. Il est valable 10
        minutes.
      </>
    );

  if (options?.demo)
    return (
      <AuthFrame
        title="Choisissez un profil"
        description="Un clic et vous êtes dans l'application. Tout est fictif et remis à neuf chaque nuit."
      >
        <DemoProfiles
          profiles={options.profiles}
          onEnter={async (profile) => {
            await post('/auth/demo', { profile });
            await enter();
          }}
        />
      </AuthFrame>
    );
  if (step.name === 'login')
    return (
      <AuthFrame proofs={0} title="Connexion" description="Accédez à vos dossiers d'audit.">
        <Form
          fields={[
            { name: 'email', label: 'Adresse e-mail', type: 'email', required: true },
            { name: 'password', label: 'Mot de passe', type: 'password', required: true },
          ]}
          submit="Continuer"
          onSubmit={async (v) => {
            const r = await post<{ step: 'PASSWORD' | 'ENROLL'; methods: Method[] }>(
              '/auth/login',
              v,
            );
            // Code par e-mail pour tous, sauf le super admin et ceux qui ont choisi Authenticator.
            const first =
              r.step === 'ENROLL' && r.methods.includes('email')
                ? 'email'
                : (r.methods[0] ?? 'totp');
            setEmail(String(v.email));
            setApp(false);
            setMethod(first);
            setStep({ name: r.step === 'ENROLL' ? 'enroll' : 'factor', methods: r.methods });
            if (first === 'email') void sendCode();
          }}
        />
        <SignupLink className="mt-4 flex min-h-12 items-center justify-center rounded-lg border border-trait font-medium text-canard-fonce transition-colors hover:border-canard hover:text-canard" />
        <DemoLink className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-lg border border-trait font-medium text-canard-fonce transition-colors hover:border-canard hover:text-canard" />
      </AuthFrame>
    );
  if (step.name === 'codes')
    return (
      <AuthFrame proofs={2} title="Codes de secours">
        <BackupCodes codes={step.codes} onDone={() => void enter()} />
      </AuthFrame>
    );
  const byApp = app || (step.name === 'enroll' && !step.methods.includes('email'));
  if (step.name === 'enroll')
    return (
      <AuthFrame
        proofs={1}
        title={byApp ? 'Protégez votre compte' : 'Vérifiez votre e-mail'}
        description={byApp ? undefined : sent}
      >
        {byApp ? (
          <TotpSetup onDone={(codes) => setStep({ name: 'codes', codes })} />
        ) : (
          <>
            {emailForm}
            <div className="mt-5 border-t border-trait pt-4">
              <Button kind="lien" onClick={() => setApp(true)}>
                Utiliser plutôt l&apos;application Authenticator
              </Button>
            </div>
          </>
        )}
      </AuthFrame>
    );
  return (
    <AuthFrame
      proofs={1}
      title={method === 'email' ? 'Vérifiez votre e-mail' : 'Double authentification'}
      description={
        method === 'email'
          ? sent
          : method === 'totp'
            ? "Ouvrez l'application Authenticator de votre téléphone."
            : 'Chaque code de secours sert une seule fois.'
      }
    >
      {method === 'email' ? (
        emailForm
      ) : method === 'totp' ? (
        <CodeForm
          label="Code affiché par l'application"
          onSubmit={(code) => verify(code, 'totp')}
        />
      ) : (
        <Form
          fields={[
            { name: 'code', label: 'Code de secours (XXXXX-XXXXX)', required: true, max: 11 },
          ]}
          submit="Valider"
          onSubmit={(v) => verify(String(v.code), 'backup')}
        />
      )}
      <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t border-trait pt-4">
        {step.methods
          .filter((m) => m !== method)
          .map((m) => (
            <Button
              key={m}
              kind="lien"
              onClick={() => {
                setMethod(m);
                if (m === 'email') void sendCode();
              }}
            >
              {LABELS[m]}
            </Button>
          ))}
        <Button
          kind="lien"
          onClick={() => {
            setStep({ name: 'login' });
            notify('Reprenez la connexion');
          }}
        >
          Changer de compte
        </Button>
      </div>
    </AuthFrame>
  );
}
