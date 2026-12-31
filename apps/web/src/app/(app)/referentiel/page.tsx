'use client';
import { useState } from 'react';
import { Badge, Button, Card, Form, PageTitle, State, useAction } from '@/components/ui';
import { del, put, useApi } from '@/lib/api';
import { useMe } from '@/lib/me';

interface Reference {
  cycles: { code: string; label: string }[];
  rules: { prefix: string; cycleCode: string }[];
  ownRules: { id: string; prefix: string; cycleCode: string }[];
  accounts: { number: string; label: string }[];
  templates: {
    id: string;
    cycleCode: string;
    title: string;
    procedures: string[];
    questions: { label: string }[];
  }[];
}
export default function ReferencePage() {
  const me = useMe();
  const { data, error, reload } = useApi<Reference>('/reference');
  const [search, setSearch] = useState('');
  const { run } = useAction();
  const accounts = (data?.accounts ?? []).filter(
    (a) => a.number.startsWith(search) || a.label.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <PageTitle
        title="Référentiel SYSCOHADA révisé"
        subtitle="Cycles, trames de travail et plan comptable"
      />
      <State data={data} error={error}>
        {data && (
          <div className="grid items-start gap-4 xl:grid-cols-2">
            <Card title="Cycles et comptes rattachés" flush>
              <table className="tableau">
                <tbody>
                  {data.cycles.map((c) => (
                    <tr key={c.code}>
                      <td className="font-medium">{c.code}</td>
                      <td>
                        {c.label}
                        <span className="block text-xs text-gris">
                          {data.rules
                            .filter((r) => r.cycleCode === c.code)
                            .map((r) => r.prefix)
                            .join(', ') || 'Aucun compte'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <div className="space-y-4">
              <Card title="Règles propres au cabinet">
                <p className="mb-3 text-gris">
                  Le préfixe le plus long l&apos;emporte ; à longueur égale, la règle du cabinet.
                  Elles s&apos;appliquent aux prochains imports.
                </p>
                {data.ownRules.map((r) => (
                  <p
                    key={r.id}
                    className="flex items-center justify-between border-t border-trait py-2"
                  >
                    <span>
                      Comptes {r.prefix}… → <Badge tone="canard">{r.cycleCode}</Badge>
                    </span>
                    {me.can('reference.manage') && (
                      <Button
                        kind="lien"
                        onClick={() =>
                          void run(async () => {
                            await del(`/reference/rules/${r.id}`);
                            await reload();
                          }, 'Règle supprimée')
                        }
                      >
                        Supprimer
                      </Button>
                    )}
                  </p>
                ))}
                {me.can('reference.manage') && (
                  <Form
                    key={data.ownRules.length}
                    submit="Ajouter la règle"
                    fields={[
                      {
                        name: 'prefix',
                        label: 'Préfixe de compte',
                        required: true,
                        half: true,
                        max: 8,
                      },
                      {
                        name: 'cycleCode',
                        label: 'Cycle',
                        type: 'select',
                        required: true,
                        half: true,
                        options: data.cycles.map((c) => [c.code, `${c.code} · ${c.label}`]),
                      },
                    ]}
                    onSubmit={async (v) => {
                      await put('/reference/rules', v);
                      await reload();
                    }}
                  />
                )}
              </Card>
              <Card title="Trames de travail">
                {data.templates.map((t) => (
                  <details key={t.id} className="border-b border-trait py-2 last:border-0">
                    <summary>
                      {t.cycleCode} · {t.title}
                    </summary>
                    <ul className="mt-2 list-disc pl-6 text-gris">
                      {t.procedures.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                      {t.questions.map((q) => (
                        <li key={q.label}>{q.label}</li>
                      ))}
                    </ul>
                  </details>
                ))}
              </Card>
            </div>
            <div className="xl:col-span-2">
              <Card
                title="Plan comptable"
                flush
                action={
                  <input
                    type="search"
                    aria-label="Rechercher un compte"
                    placeholder="Numéro ou intitulé"
                    className="champ max-w-60"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                }
              >
                <div className="max-h-96 overflow-y-auto">
                  <table className="tableau">
                    <tbody>
                      {accounts.map((a) => (
                        <tr key={a.number}>
                          <td className={a.number.length === 2 ? 'font-semibold' : 'pl-6'}>
                            {a.number}
                          </td>
                          <td className={a.number.length === 2 ? 'font-semibold' : ''}>
                            {a.label}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          </div>
        )}
      </State>
    </>
  );
}
