'use client';
import { GLOBAL_ROLES, ROLE_LABELS, type GlobalRole } from '@audit/shared';
import { useRef, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Dialog,
  Form,
  notify,
  orNull,
  PageTitle,
  State,
  useAction,
} from '@/components/ui';
import { api, date, del, patch, post, put, useApi } from '@/lib/api';
import type { Member } from '@/lib/types';

const ROLES = GLOBAL_ROLES.map((r): [string, string] => [r, ROLE_LABELS[r]]);
function Logo() {
  const { data, reload } = useApi<{ image: string | null }>('/cabinet/logo');
  const input = useRef<HTMLInputElement>(null);
  const { busy, run } = useAction();
  const send = (file: File) =>
    run(async () => {
      const form = new FormData();
      form.append('file', file);
      await api('/cabinet/logo', { method: 'PUT', form });
      await reload();
    }, 'Logo enregistré');
  return (
    <div className="mb-5 flex flex-wrap items-center gap-4 border-b border-trait pb-5">
      {data?.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={data.image} alt="Logo du cabinet" className="max-h-12 max-w-48" />
      )}
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg"
        className="hidden"
        tabIndex={-1}
        aria-label="Logo du cabinet"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void send(file);
        }}
      />
      <Button kind="trait" disabled={busy} onClick={() => input.current?.click()}>
        {data?.image ? 'Changer le logo' : 'Ajouter le logo'}
      </Button>
      {data?.image && (
        <Button
          kind="lien"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await del('/cabinet/logo');
              await reload();
            }, 'Logo retiré')
          }
        >
          Retirer
        </Button>
      )}
      <p className="text-xs text-gris">Affiché en tête des PDF. PNG ou JPEG, 300 Ko au plus.</p>
    </div>
  );
}

export default function UsersPage() {
  const members = useApi<Member[]>('/cabinet/members');
  const invitations =
    useApi<{ id: string; email: string; role: GlobalRole; expiresAt: string }[]>(
      '/cabinet/invitations',
    );
  const cabinet = useApi<{
    name: string;
    orderNumber: string | null;
    address: string | null;
    retentionYears: number;
  }>('/cabinet');
  const [dialog, setDialog] = useState<'invite' | Member>();
  const { busy, run } = useAction();
  const c = cabinet.data;
  return (
    <>
      <PageTitle title="Cabinet et utilisateurs">
        <Button onClick={() => setDialog('invite')}>Inviter</Button>
      </PageTitle>
      <div className="space-y-4">
        <State data={members.data} error={members.error}>
          <Card title="Utilisateurs" flush>
            <table className="tableau">
              <thead>
                <tr>
                  <th>Nom</th>
                  <th>Fonction</th>
                  <th>Double authentification</th>
                  <th>État</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {members.data?.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <span className="font-medium">{m.fullName}</span>
                      <span className="block text-xs text-gris">{m.email}</span>
                    </td>
                    <td>
                      {ROLE_LABELS[m.role]}
                      {m.admin && (
                        <span className="block text-xs text-gris">Gère aussi les comptes</span>
                      )}
                    </td>
                    <td>
                      {m.twoFactor === 'TOTP'
                        ? 'Authenticator'
                        : m.twoFactor === 'EMAIL'
                          ? 'Code par e-mail'
                          : 'À activer'}
                    </td>
                    <td>
                      <Badge tone={m.active ? 'canard' : 'gris'}>
                        {m.active ? 'Actif' : 'Désactivé'}
                      </Badge>
                    </td>
                    <td className="n">
                      <Button kind="lien" onClick={() => setDialog(m)}>
                        Gérer
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </State>
        {!!invitations.data?.length && (
          <Card title="Invitations en attente" flush>
            <table className="tableau">
              <tbody>
                {invitations.data.map((i) => (
                  <tr key={i.id}>
                    <td>{i.email}</td>
                    <td>{ROLE_LABELS[i.role]}</td>
                    <td>
                      {new Date(i.expiresAt) < new Date() ? (
                        <Badge tone="alerte">Expirée</Badge>
                      ) : (
                        `Expire le ${date(i.expiresAt)}`
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
        {c && (
          <Card title="Paramètres du cabinet">
            <Logo />
            <Form
              submit="Enregistrer"
              initial={{
                name: c.name,
                orderNumber: c.orderNumber ?? '',
                address: c.address ?? '',
                retentionYears: String(c.retentionYears),
              }}
              fields={[
                { name: 'name', label: 'Raison sociale', required: true, half: true, max: 160 },
                {
                  name: 'orderNumber',
                  label: "Numéro d'inscription à l'Ordre",
                  half: true,
                  max: 60,
                },
                { name: 'address', label: 'Adresse', half: true, max: 300 },
                {
                  name: 'retentionYears',
                  label: 'Conservation des dossiers (années)',
                  type: 'number',
                  required: true,
                  half: true,
                  hint: 'De 10 à 30 ans, à partir de la fin de l’exercice.',
                },
              ]}
              onSubmit={async (v) => {
                await put('/cabinet', {
                  name: v.name,
                  orderNumber: orNull(v.orderNumber),
                  address: orNull(v.address),
                  retentionYears: Number(v.retentionYears),
                });
                notify('Paramètres enregistrés');
              }}
            />
          </Card>
        )}
      </div>
      {dialog === 'invite' && (
        <Dialog title="Inviter un collaborateur" onClose={() => setDialog(undefined)}>
          <Form
            submit="Envoyer l'invitation"
            fields={[
              { name: 'email', label: 'Adresse e-mail', type: 'email', required: true },
              { name: 'role', label: 'Fonction', type: 'select', required: true, options: ROLES },
            ]}
            onSubmit={async (v) => {
              await post('/cabinet/invitations', v);
              setDialog(undefined);
              notify('Invitation envoyée');
              await invitations.reload();
            }}
          />
        </Dialog>
      )}
      {dialog && dialog !== 'invite' && (
        <Dialog title={dialog.fullName} onClose={() => setDialog(undefined)}>
          <Form
            submit="Enregistrer"
            initial={{ role: dialog.role, active: dialog.active, admin: dialog.admin }}
            fields={[
              { name: 'role', label: 'Fonction', type: 'select', required: true, options: ROLES },
              { name: 'active', label: 'Accès actif', type: 'checkbox' },
              {
                name: 'admin',
                label: 'Gère aussi les comptes du cabinet (associé signataire seulement)',
                type: 'checkbox',
              },
            ]}
            onSubmit={async (v) => {
              await patch(`/cabinet/members/${dialog.id}`, v);
              setDialog(undefined);
              await members.reload();
            }}
          />
          <div className="mt-5 border-t border-trait pt-4">
            <p className="mb-2 text-gris">
              Téléphone perdu : la personne sera déconnectée et refera l&apos;activation à sa
              prochaine connexion.
            </p>
            <Button
              kind="danger"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await post(`/cabinet/members/${dialog.id}/reset-2fa`);
                  setDialog(undefined);
                  await members.reload();
                }, 'Double authentification réinitialisée')
              }
            >
              Réinitialiser la double authentification
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
