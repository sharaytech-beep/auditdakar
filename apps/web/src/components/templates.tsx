'use client';
import { useState } from 'react';
import { del, post, put } from '@/lib/api';
import { Badge, Button, Card, Dialog, Form, notify, useAction, type FieldDef } from './ui';

export interface Template {
  id: string;
  cycleCode: string;
  title: string;
  objectives: string;
  procedures: string[];
  questions: { label: string; kind: 'OUI_NON' | 'TEXTE' }[];
}
type Editing = { mode: 'new' } | { mode: 'customize' | 'edit'; template: Template };

const lines = (v: unknown) =>
  String(v)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
const key = (t: Template) => `${t.cycleCode}|${t.title}`;

/** Trames standard et trames du cabinet. Une trame du cabinet remplace la trame standard de même cycle et même titre. */
export function Templates({
  cycles,
  standard,
  own,
  canEdit,
  onChange,
}: {
  cycles: { code: string; label: string }[];
  standard: Template[];
  own: Template[];
  canEdit: boolean;
  onChange: () => Promise<unknown>;
}) {
  const [editing, setEditing] = useState<Editing>();
  const [removing, setRemoving] = useState<Template>();
  const { busy, run } = useAction();
  const names = new Set(standard.map(key));
  const replaced = new Set(own.map(key));
  const order = (t: Template) => cycles.findIndex((c) => c.code === t.cycleCode);
  const all = [
    ...standard.filter((t) => !replaced.has(key(t))).map((t) => ({ ...t, mine: false })),
    ...own.map((t) => ({ ...t, mine: true })),
  ].sort((a, b) => order(a) - order(b));
  const edited = editing && editing.mode !== 'new' ? editing.template : undefined;
  // Renommer une trame qui en remplace une standard ferait réapparaître cette dernière.
  const fixed = !!edited && names.has(key(edited));
  const identity: FieldDef[] = [
    {
      name: 'cycleCode',
      label: 'Cycle',
      type: 'select',
      required: true,
      half: true,
      options: cycles.map((c) => [c.code, `${c.code} · ${c.label}`]),
    },
    { name: 'title', label: 'Titre', required: true, half: true, max: 200 },
  ];
  const questions = (kind: string) =>
    (edited?.questions ?? [])
      .filter((q) => q.kind === kind)
      .map((q) => q.label)
      .join('\n');
  return (
    <Card
      title="Trames de travail"
      action={
        canEdit && (
          <Button kind="trait" onClick={() => setEditing({ mode: 'new' })}>
            Nouvelle trame
          </Button>
        )
      }
    >
      <p className="mb-3 text-gris">
        Chaque nouvelle mission reçoit une feuille par trame. Les missions déjà créées ne changent
        pas.
      </p>
      {all.map((t) => (
        <details key={t.id} className="border-b border-trait py-2 last:border-0">
          <summary>
            {t.cycleCode} · {t.title}{' '}
            {t.mine && (
              <Badge tone="canard">{names.has(key(t)) ? 'Personnalisée' : 'Du cabinet'}</Badge>
            )}
          </summary>
          {t.objectives && <p className="mt-2 text-gris">{t.objectives}</p>}
          <ul className="mt-2 list-disc pl-6 text-gris">
            {t.procedures.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
            {t.questions.map((q, i) => (
              <li key={`q${i}`}>{q.label}</li>
            ))}
          </ul>
          {canEdit && (
            <div className="mt-2 flex gap-4">
              <Button
                kind="lien"
                aria-label={`${t.mine ? 'Modifier' : 'Personnaliser'} ${t.cycleCode} · ${t.title}`}
                onClick={() => setEditing({ mode: t.mine ? 'edit' : 'customize', template: t })}
              >
                {t.mine ? 'Modifier' : 'Personnaliser'}
              </Button>
              {t.mine && (
                <Button
                  kind="lien"
                  aria-label={`${names.has(key(t)) ? 'Revenir au standard' : 'Supprimer'} ${t.cycleCode} · ${t.title}`}
                  onClick={() => setRemoving(t)}
                >
                  {names.has(key(t)) ? 'Revenir au standard' : 'Supprimer'}
                </Button>
              )}
            </div>
          )}
        </details>
      ))}
      {editing && (
        <Dialog
          wide
          title={
            edited
              ? `${editing.mode === 'edit' ? 'Modifier' : 'Personnaliser'} : ${edited.cycleCode} · ${edited.title}`
              : 'Nouvelle trame'
          }
          onClose={() => setEditing(undefined)}
        >
          <Form
            submit="Enregistrer la trame"
            onCancel={() => setEditing(undefined)}
            initial={{
              cycleCode: edited?.cycleCode ?? '',
              title: edited?.title ?? '',
              objectives: edited?.objectives ?? '',
              procedures: edited?.procedures.join('\n') ?? '',
              yesNo: questions('OUI_NON'),
              free: questions('TEXTE'),
            }}
            fields={[
              ...(fixed ? [] : identity),
              { name: 'objectives', label: 'Objectifs', type: 'textarea', max: 5000, rows: 2 },
              {
                name: 'procedures',
                label: 'Diligences (une par ligne)',
                type: 'textarea',
                required: true,
                rows: 8,
              },
              {
                name: 'yesNo',
                label: 'Questions à réponse oui ou non (une par ligne)',
                type: 'textarea',
              },
              {
                name: 'free',
                label: 'Questions à réponse libre (une par ligne)',
                type: 'textarea',
                rows: 2,
              },
            ]}
            onSubmit={async (v) => {
              const body = {
                cycleCode: fixed ? edited!.cycleCode : v.cycleCode,
                title: fixed ? edited!.title : v.title,
                objectives: v.objectives,
                procedures: lines(v.procedures),
                questions: [
                  ...lines(v.yesNo).map((label) => ({ label, kind: 'OUI_NON' })),
                  ...lines(v.free).map((label) => ({ label, kind: 'TEXTE' })),
                ],
              };
              if (editing.mode === 'edit') await put(`/reference/templates/${edited!.id}`, body);
              else await post('/reference/templates', body);
              setEditing(undefined);
              notify('Trame enregistrée');
              await onChange();
            }}
          />
        </Dialog>
      )}
      {removing && (
        <Dialog
          title={names.has(key(removing)) ? 'Revenir à la trame standard' : 'Supprimer la trame'}
          onClose={() => setRemoving(undefined)}
        >
          <p>
            Votre version de « {removing.cycleCode} · {removing.title} » sera supprimée. Les
            missions déjà créées ne changent pas.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button kind="trait" onClick={() => setRemoving(undefined)}>
              Annuler
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await del(`/reference/templates/${removing.id}`);
                  setRemoving(undefined);
                  await onChange();
                }, 'Trame supprimée')
              }
            >
              Supprimer ma version
            </Button>
          </div>
        </Dialog>
      )}
    </Card>
  );
}
