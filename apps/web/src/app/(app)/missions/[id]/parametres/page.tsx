'use client';
import { GLOBAL_ROLES, MISSION_ROLES, ROLE_LABELS } from '@audit/shared';
import { MISSION_FIELDS, missionBody, missionValues } from '@/components/mission-form';
import { Button, Card, Form, notify, useAction } from '@/components/ui';
import { del, put, useApi } from '@/lib/api';
import { useMe } from '@/lib/me';
import { useMission } from '@/lib/mission';
import type { Member } from '@/lib/types';

export default function SettingsPage() {
  const me = useMe();
  const { mission: m, reload, open, may } = useMission();
  const { data: staff } = useApi<Member[]>('/cabinet/members');
  const { busy, run } = useAction();
  const manage = open && (may('mission.manage') || me.can('missions.readAll'));
  const available = (staff ?? []).filter(
    (s) => s.active && s.role !== GLOBAL_ROLES[0] && !m.members.some((x) => x.userId === s.userId),
  );
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Card title="Équipe de la mission">
        <ul className="mb-4 divide-y divide-trait">
          {m.members.map((x) => (
            <li key={x.userId} className="flex items-center justify-between py-2">
              <span>
                <span className="font-medium">{x.fullName}</span>
                <span className="block text-xs text-gris">{ROLE_LABELS[x.role]}</span>
              </span>
              {manage && (
                <Button
                  kind="lien"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await del(`/missions/${m.id}/members/${x.userId}`);
                      await reload();
                    }, 'Membre retiré')
                  }
                >
                  Retirer
                </Button>
              )}
            </li>
          ))}
        </ul>
        {manage && (
          <Form
            key={m.members.length}
            submit="Ajouter"
            fields={[
              {
                name: 'userId',
                label: 'Collaborateur',
                type: 'select',
                required: true,
                half: true,
                options: available.map((s) => [s.userId, `${s.fullName} (${ROLE_LABELS[s.role]})`]),
              },
              {
                name: 'role',
                label: 'Rôle dans la mission',
                type: 'select',
                required: true,
                half: true,
                options: MISSION_ROLES.map((r) => [r, ROLE_LABELS[r]]),
              },
            ]}
            onSubmit={async (v) => {
              await put(`/missions/${m.id}/members`, v);
              await reload();
            }}
          />
        )}
      </Card>
      <Card title="Seuils, calendrier et visas">
        <fieldset disabled={!manage}>
          <Form
            submit="Enregistrer"
            fields={MISSION_FIELDS}
            initial={missionValues(m)}
            onSubmit={async (v) => {
              await put(`/missions/${m.id}`, missionBody(v));
              await reload();
              notify('Paramètres enregistrés');
            }}
          />
        </fieldset>
      </Card>
    </div>
  );
}
