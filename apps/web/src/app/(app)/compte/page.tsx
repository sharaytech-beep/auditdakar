'use client';
import { useState } from 'react';
import { BackupCodes, TotpSetup } from '@/components/two-factor';
import { Badge, Button, Card, Dialog, Form, PageTitle, useAction } from '@/components/ui';
import { ApiError, dateTime, post, useApi } from '@/lib/api';
import { useMe } from '@/lib/me';

export default function AccountPage() {
  const me = useMe();
  const { data: sessions } =
    useApi<{ id: string; ip: string; userAgent: string; lastSeenAt: string; current: boolean }[]>(
      '/auth/sessions',
    );
  const [totp, setTotp] = useState<true | string[]>();
  const { run } = useAction();
  return (
    <>
      <PageTitle title="Mon compte" subtitle={me.email} />
      {me.mustChangePassword && (
        <p role="alert" className="mb-4 border-l-2 border-moutarde bg-white p-3">
          Choisissez un nouveau mot de passe pour continuer.
        </p>
      )}
      {!me.cabinetId && !me.isPlatformAdmin && (
        <p className="mb-4 border-l-2 border-moutarde bg-white p-3">
          {me.cabinets.length
            ? 'Choisissez un cabinet dans le menu.'
            : "Votre compte n'est rattaché à aucun cabinet actif."}
        </p>
      )}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Card title="Mot de passe">
          <Form
            submit="Changer le mot de passe"
            fields={[
              { name: 'password', label: 'Mot de passe actuel', type: 'password', required: true },
              {
                name: 'newPassword',
                label: 'Nouveau mot de passe',
                type: 'password',
                required: true,
                hint: '12 caractères au minimum. Vos autres appareils seront déconnectés.',
              },
              { name: 'confirm', label: 'Confirmation', type: 'password', required: true },
            ]}
            onSubmit={async (v) => {
              if (v.newPassword !== v.confirm)
                throw new ApiError(
                  400,
                  'CONFIRMATION',
                  'La confirmation est différente du nouveau mot de passe',
                );
              await post('/auth/password', {
                currentPassword: v.password,
                newPassword: v.newPassword,
              });
              window.location.assign('/');
            }}
          />
        </Card>
        <div className="space-y-4">
          <Card title="Double authentification">
            <p className="mb-3">
              {me.totpEnabled
                ? 'Application Authenticator activée.'
                : 'Code par e-mail. L’application Authenticator est plus sûre.'}
            </p>
            {!me.totpEnabled && (
              <Button kind="trait" onClick={() => setTotp(true)}>
                Activer Authenticator
              </Button>
            )}
          </Card>
          <Card title="Appareils connectés">
            <ul className="mb-3 divide-y divide-trait">
              {sessions?.map((s) => (
                <li key={s.id} className="py-2">
                  {s.current && <Badge tone="canard">Cet appareil</Badge>}{' '}
                  <span className="break-words">{s.userAgent || 'Appareil inconnu'}</span>
                  <span className="block text-xs text-gris">
                    {s.ip} · {dateTime(s.lastSeenAt)}
                  </span>
                </li>
              ))}
            </ul>
            <Button
              kind="danger"
              onClick={() =>
                void run(async () => {
                  await post('/auth/logout-all');
                  window.location.assign('/connexion');
                })
              }
            >
              Déconnecter tous les appareils
            </Button>
          </Card>
        </div>
      </div>
      {totp && (
        <Dialog
          title="Application Authenticator"
          onClose={() => (Array.isArray(totp) ? window.location.reload() : setTotp(undefined))}
        >
          {Array.isArray(totp) ? (
            <BackupCodes codes={totp} onDone={() => window.location.reload()} />
          ) : (
            <TotpSetup onDone={setTotp} />
          )}
        </Dialog>
      )}
    </>
  );
}
