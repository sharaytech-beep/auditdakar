'use client';
import { useState } from 'react';
import { AuthFrame } from '@/components/auth-frame';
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

async function enter() {
  const me = await api<Me>('/auth/me');
  window.location.assign(
    me.mustChangePassword
      ? '/compte'
      : me.isPlatformAdmin && !me.cabinetId
        ? '/plateforme'
        : me.cabinetId
          ? me.role === 'ADMIN_CABINET'
            ? '/utilisateurs'
            : '/missions'
          : '/compte',
  );
}

export default function LoginPage() {
  const [step, setStep] = useState<Step>({ name: 'login' });
  const [method, setMethod] = useState<Method>('totp');
  const [sent, setSent] = useState(false);
  const [app, setApp] = useState(false);
  const { busy, run } = useAction();
  const sendCode = () =>
    run(async () => {
      await post('/auth/2fa/email');
      setSent(true);
    }, 'Code envoyé par e-mail');
  const verify = async (code: string, m: Method) => {
    const r = await post<{ backupCodes?: string[] }>('/auth/2fa/verify', { method: m, code });
    if (r.backupCodes) setStep({ name: 'codes', codes: r.backupCodes });
    else await enter();
  };
  const emailForm = (
    <Form
      fields={[
        { name: 'code', label: 'Code à 6 chiffres reçu par e-mail', required: true, max: 6 },
      ]}
      submit="Valider"
      onSubmit={(v) => verify(String(v.code), 'email')}
    />
  );

  if (step.name === 'login')
    return (
      <AuthFrame title="Connexion">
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
            setSent(false);
            setMethod(r.methods[0] ?? 'totp');
            setStep({ name: r.step === 'ENROLL' ? 'enroll' : 'factor', methods: r.methods });
          }}
        />
      </AuthFrame>
    );
  if (step.name === 'codes')
    return (
      <AuthFrame title="Codes de secours">
        <BackupCodes codes={step.codes} onDone={() => void enter()} />
      </AuthFrame>
    );
  if (step.name === 'enroll')
    return (
      <AuthFrame title="Protégez votre compte">
        {app || !step.methods.includes('email') ? (
          <TotpSetup onDone={(codes) => setStep({ name: 'codes', codes })} />
        ) : sent ? (
          emailForm
        ) : (
          <div className="space-y-3">
            <p className="text-gris">
              La double authentification est obligatoire. Choisissez votre méthode :
            </p>
            <Button className="w-full" onClick={() => setApp(true)}>
              Application Authenticator (conseillé)
            </Button>
            <Button className="w-full" kind="trait" disabled={busy} onClick={() => void sendCode()}>
              Code par e-mail
            </Button>
          </div>
        )}
      </AuthFrame>
    );
  return (
    <AuthFrame title="Double authentification">
      {method === 'email' && !sent ? (
        <Button className="w-full" disabled={busy} onClick={() => void sendCode()}>
          Recevoir un code par e-mail
        </Button>
      ) : method === 'email' ? (
        emailForm
      ) : (
        <Form
          key={method}
          fields={[
            {
              name: 'code',
              label:
                method === 'totp'
                  ? "Code affiché par l'application"
                  : 'Code de secours (XXXXX-XXXXX)',
              required: true,
              max: method === 'totp' ? 6 : 11,
            },
          ]}
          submit="Valider"
          onSubmit={(v) => verify(String(v.code), method)}
        />
      )}
      <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t border-trait pt-4">
        {step.methods
          .filter((m) => m !== method)
          .map((m) => (
            <Button key={m} kind="lien" onClick={() => setMethod(m)}>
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
