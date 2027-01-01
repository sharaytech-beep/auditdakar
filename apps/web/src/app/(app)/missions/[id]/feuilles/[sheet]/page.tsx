'use client';
import { formatAmount, ROLE_LABELS, type RichText } from '@audit/shared';
import { Lock, RotateCcw, Stamp, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DocumentList, UploadButton } from '@/components/documents';
import { NoteList } from '@/components/notes';
import { RichTextField } from '@/components/rich-text';
import {
  Badge,
  Button,
  Card,
  Dialog,
  Empty,
  fail,
  Form,
  notify,
  ReasonDialog,
  State,
  useAction,
} from '@/components/ui';
import { ApiError, dateTime, del, patch, post, put, useApi } from '@/lib/api';
import { useMission } from '@/lib/mission';
import type { Answer, Note, Procedure, Worksheet } from '@/lib/types';

const PROCEDURE: [Procedure['status'], string][] = [
  ['A_FAIRE', 'À faire'],
  ['FAIT', 'Fait'],
  ['NON_APPLICABLE', 'Non applicable'],
  ['CONSTAT', 'Constat'],
];
const SAVE_DELAY = 1200;

/** Enregistrement automatique différé ; flush() force l'envoi (avant un visa ou en quittant la page). */
function useAutosave<T>(save: (v: T) => Promise<unknown>) {
  const pending = useRef<{ value: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const saveRef = useRef(save);
  const [state, setState] = useState<'' | 'attente' | 'enregistré' | 'échec'>('');
  useEffect(() => {
    saveRef.current = save;
  });
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const p = pending.current;
    if (!p) return chain.current;
    pending.current = null;
    // Un envoi à la fois, dans l'ordre : la version suit.
    const next = chain.current.catch(() => undefined).then(() => saveRef.current(p.value));
    chain.current = next;
    next.then(
      () => setState(pending.current ? 'attente' : 'enregistré'),
      (e) => {
        setState('échec');
        fail(e);
      },
    );
    return next;
  }, []);
  const change = useCallback(
    (value: T) => {
      pending.current = { value };
      setState('attente');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush().catch(() => undefined), SAVE_DELAY);
    },
    [flush],
  );
  useEffect(() => () => void flush().catch(() => undefined), [flush]);
  return { change, flush, state };
}
const SaveState = ({ state }: { state: string }) => (
  <span
    role="status"
    className={`text-xs ${state === 'échec' ? 'font-medium text-alerte' : 'text-gris'}`}
  >
    {state === 'attente'
      ? 'Enregistrement…'
      : state === 'enregistré'
        ? 'Enregistré'
        : state === 'échec'
          ? 'Non enregistré'
          : ''}
  </span>
);

function ProcedureRow({
  p,
  disabled,
  register,
  onSaved,
}: {
  p: Procedure;
  disabled: boolean;
  register: (id: string, f: () => Promise<unknown>) => void;
  onSaved: () => void;
}) {
  const [v, setV] = useState({ status: p.status, comment: p.comment, reference: p.reference });
  const { change, flush, state } = useAutosave((x: typeof v) =>
    patch(`/procedures/${p.id}`, x).then(onSaved),
  );
  useEffect(() => register(p.id, flush), [p.id, flush, register]);
  const set = (x: Partial<typeof v>) => {
    const n = { ...v, ...x };
    setV(n);
    change(n);
  };
  return (
    <tr>
      <td className="min-w-52">
        {p.label}
        <div>
          <SaveState state={state} />
        </div>
      </td>
      <td>
        <select
          aria-label={`Statut : ${p.label}`}
          disabled={disabled}
          className={`champ min-w-32 ${v.status === 'CONSTAT' ? 'border-moutarde' : ''}`}
          value={v.status}
          onChange={(e) => set({ status: e.target.value as Procedure['status'] })}
        >
          {PROCEDURE.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </td>
      <td>
        <textarea
          aria-label={`Commentaire : ${p.label}`}
          disabled={disabled}
          rows={1}
          maxLength={5000}
          className="champ min-w-44"
          value={v.comment}
          onChange={(e) => set({ comment: e.target.value })}
        />
      </td>
      <td>
        <input
          aria-label={`Référence : ${p.label}`}
          disabled={disabled}
          maxLength={200}
          className="champ min-w-24"
          value={v.reference}
          onChange={(e) => set({ reference: e.target.value })}
        />
      </td>
    </tr>
  );
}
function AnswerRow({
  q,
  disabled,
  register,
  onSaved,
}: {
  q: Answer;
  disabled: boolean;
  register: (id: string, f: () => Promise<unknown>) => void;
  onSaved: () => void;
}) {
  const [v, setV] = useState({ answer: q.answer ?? '', comment: q.comment });
  const { change, flush, state } = useAutosave((x: typeof v) =>
    patch(`/answers/${q.id}`, { answer: x.answer || null, comment: x.comment }).then(onSaved),
  );
  useEffect(() => register(q.id, flush), [q.id, flush, register]);
  const set = (x: Partial<typeof v>) => {
    const n = { ...v, ...x };
    setV(n);
    change(n);
  };
  return (
    <tr>
      <td className="min-w-52">
        {q.label}
        <div>
          <SaveState state={state} />
        </div>
      </td>
      <td>
        {q.kind === 'OUI_NON' ? (
          <select
            aria-label={`Réponse : ${q.label}`}
            disabled={disabled}
            className="champ min-w-32"
            value={v.answer}
            onChange={(e) => set({ answer: e.target.value })}
          >
            <option value="">—</option>
            <option value="OUI">Oui</option>
            <option value="NON">Non</option>
            <option value="N/A">Non applicable</option>
          </select>
        ) : (
          <textarea
            aria-label={`Réponse : ${q.label}`}
            disabled={disabled}
            rows={2}
            maxLength={2000}
            className="champ min-w-44"
            value={v.answer}
            onChange={(e) => set({ answer: e.target.value })}
          />
        )}
      </td>
      <td>
        <textarea
          aria-label={`Commentaire : ${q.label}`}
          disabled={disabled}
          rows={1}
          maxLength={5000}
          className="champ min-w-44"
          value={v.comment}
          onChange={(e) => set({ comment: e.target.value })}
        />
      </td>
    </tr>
  );
}

function Texts({
  w,
  disabled,
  register,
  onSaved,
}: {
  w: Worksheet;
  disabled: boolean;
  register: (id: string, f: () => Promise<unknown>) => void;
  onSaved: () => void;
}) {
  const [v, setV] = useState<{ objectives: string; findings: RichText; conclusion: RichText }>({
    objectives: w.objectives,
    findings: w.findings,
    conclusion: w.conclusion,
  });
  const version = useRef(w.version);
  const { change, flush, state } = useAutosave(async (x: typeof v) => {
    version.current = (
      await put<{ version: number }>(`/worksheets/${w.id}`, { version: version.current, ...x })
    ).version;
    onSaved();
  });
  useEffect(() => register('texts', flush), [flush, register]);
  const set = (x: Partial<typeof v>) => {
    const n = { ...v, ...x };
    setV(n);
    change(n);
  };
  return (
    <Card title="Constats et conclusion" action={<SaveState state={state} />}>
      <div className="space-y-4">
        {disabled ? (
          <p>
            <span className="mb-1 block text-xs font-medium text-gris">Objectifs</span>
            {v.objectives || '—'}
          </p>
        ) : (
          <div>
            <label htmlFor="objectifs" className="mb-1 block text-xs font-medium text-gris">
              Objectifs
            </label>
            <textarea
              id="objectifs"
              rows={2}
              maxLength={5000}
              className="champ"
              value={v.objectives}
              onChange={(e) => set({ objectives: e.target.value })}
            />
          </div>
        )}
        <RichTextField
          id="constats"
          label="Constats"
          value={v.findings}
          disabled={disabled}
          onChange={(findings) => set({ findings })}
        />
        <RichTextField
          id="conclusion"
          label="Conclusion"
          value={v.conclusion}
          disabled={disabled}
          onChange={(conclusion) => set({ conclusion })}
        />
      </div>
    </Card>
  );
}

export default function WorksheetPage() {
  const { sheet } = useParams<{ sheet: string }>();
  const router = useRouter();
  const { mission, reload: reloadMission, open, may } = useMission();
  const { data: w, error, reload } = useApi<Worksheet>(`/worksheets/${sheet}`);
  const { data: notes, reload: reloadNotes } = useApi<Note[]>(
    `/missions/${mission.id}/notes?worksheet=${sheet}`,
  );
  const [dialog, setDialog] = useState<
    'reopen' | 'delete' | 'note' | 'anomaly' | 'ref' | 'procedure'
  >();
  const { busy, run } = useAction();
  const flushes = useRef(new Map<string, () => Promise<unknown>>());
  const register = useCallback(
    (id: string, f: () => Promise<unknown>) => void flushes.current.set(id, f),
    [],
  );
  useEffect(() => {
    flushes.current = new Map();
  }, [sheet]);
  const refresh = async () => {
    await Promise.all([reload(), reloadNotes(), reloadMission()]);
  };
  const close = async () => {
    setDialog(undefined);
    await refresh();
  };
  if (!w)
    return (
      <State data={w} error={error}>
        {null}
      </State>
    );

  const active = w.visas.filter((v) => !v.revokedAt);
  const editable = open && may('worksheet.write') && !active.length;
  const next = w.circuit[active.length];
  const sign = async () => {
    // Rien ne doit être visé avant que les dernières saisies soient enregistrées.
    await Promise.all([...flushes.current.values()].map((f) => f())).catch(() => {
      throw new ApiError(
        409,
        'SAISIE',
        'Une saisie n’a pas pu être enregistrée : corrigez-la avant de viser',
      );
    });
    await post(`/worksheets/${w.id}/visas`);
    await refresh();
  };
  const state = `${w.id}-${editable}`;
  return (
    <div className="space-y-4">
      <section
        className={`rounded-lg border bg-white p-4 ${w.locked ? 'border-canard' : 'border-trait'}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-canard-fonce">
              {w.cycleCode} · {w.title}
            </h2>
            <p className="text-xs text-gris">
              {w.updatedByName
                ? `Modifiée par ${w.updatedByName} le ${dateTime(w.updatedAt)}`
                : 'Pas encore modifiée'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {w.locked && (
              <Badge tone="plein">
                <Lock size={11} className="mr-1 inline" aria-hidden />
                Verrouillée
              </Badge>
            )}
            {open && active.length > 0 && may('worksheet.reopen') && (
              <Button kind="trait" onClick={() => setDialog('reopen')}>
                <RotateCcw size={14} aria-hidden />
                Rouvrir
              </Button>
            )}
            {open && !w.visas.length && !notes?.length && may('worksheet.delete') && (
              <Button kind="trait" onClick={() => setDialog('delete')}>
                <Trash2 size={14} aria-hidden />
                Supprimer
              </Button>
            )}
            {open && next && w.myRole === next && (
              <Button disabled={busy} onClick={() => void run(sign, 'Visa apposé')}>
                <Stamp size={14} aria-hidden />
                Viser
              </Button>
            )}
          </div>
        </div>
        <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {w.circuit.map((role, i) => {
            const v = active.find((x) => x.level === i);
            return (
              <li
                key={role}
                className={`rounded-md border px-3 py-2 ${v ? 'border-canard bg-canard-clair' : i === active.length ? 'border-moutarde' : 'border-trait'}`}
              >
                <p className="text-xs font-medium">
                  {i + 1}. {ROLE_LABELS[role]}
                </p>
                {v ? (
                  <p className="mt-0.5">
                    {v.userName}
                    <span className="block text-xs text-gris">{dateTime(v.signedAt)}</span>
                    {v.intact === false && <Badge tone="alerte">Contenu modifié depuis</Badge>}
                  </p>
                ) : (
                  <p className="mt-0.5 text-gris">
                    {i === active.length ? 'Visa attendu' : 'À venir'}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
        {w.visas.some((v) => v.revokedAt) && (
          <details className="mt-3 text-xs">
            <summary className="text-canard">Visas annulés</summary>
            <ul className="mt-1 space-y-1 text-gris">
              {w.visas
                .filter((v) => v.revokedAt)
                .map((v) => (
                  <li key={v.id}>
                    {ROLE_LABELS[v.role]} — {v.userName}, visé le {dateTime(v.signedAt)}, annulé le{' '}
                    {dateTime(v.revokedAt)} : {v.revokedReason}
                  </li>
                ))}
            </ul>
          </details>
        )}
      </section>

      <Card
        title="Diligences"
        flush
        action={
          editable && (
            <Button kind="trait" onClick={() => setDialog('procedure')}>
              Ajouter
            </Button>
          )
        }
      >
        {w.procedures.length ? (
          <table className="tableau">
            <thead>
              <tr>
                <th>Diligence</th>
                <th>Statut</th>
                <th>Commentaire</th>
                <th>Référence</th>
              </tr>
            </thead>
            <tbody>
              {w.procedures.map((p) => (
                <ProcedureRow
                  key={`${state}-${p.id}`}
                  p={p}
                  disabled={!editable}
                  register={register}
                  onSaved={() => void reloadMission()}
                />
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>Aucune diligence.</Empty>
        )}
      </Card>
      {w.answers.length > 0 && (
        <Card title="Questionnaire" flush>
          <table className="tableau">
            <thead>
              <tr>
                <th>Question</th>
                <th>Réponse</th>
                <th>Commentaire</th>
              </tr>
            </thead>
            <tbody>
              {w.answers.map((q) => (
                <AnswerRow
                  key={`${state}-${q.id}`}
                  q={q}
                  disabled={!editable}
                  register={register}
                  onSaved={() => void reloadMission()}
                />
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Texts key={state} w={w} disabled={!editable} register={register} onSaved={() => undefined} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Pièces justificatives"
          action={
            editable &&
            may('document.write') && (
              <UploadButton missionId={mission.id} target={{ worksheetId: w.id }} onDone={reload} />
            )
          }
        >
          {w.documents.length ? (
            <DocumentList
              documents={w.documents}
              canDelete={editable && may('document.delete')}
              onChange={reload}
            />
          ) : (
            <Empty>Aucune pièce.</Empty>
          )}
        </Card>
        <Card
          title="Références croisées"
          action={
            editable && (
              <Button kind="trait" onClick={() => setDialog('ref')}>
                Ajouter
              </Button>
            )
          }
        >
          {w.crossRefs.length ? (
            <ul className="divide-y divide-trait">
              {w.crossRefs.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    {r.target ? (
                      <Link
                        className="text-canard hover:underline"
                        href={`/missions/${mission.id}/feuilles/${r.target.id}`}
                      >
                        {r.target.cycleCode} · {r.target.title}
                      </Link>
                    ) : (
                      <Link
                        className="text-canard hover:underline"
                        href={`/missions/${mission.id}/maitresses`}
                      >
                        Compte {r.targetAccount}
                      </Link>
                    )}
                    {r.label && <span className="block text-xs text-gris">{r.label}</span>}
                  </span>
                  {editable && (
                    <button
                      type="button"
                      aria-label="Retirer la référence"
                      className="text-alerte"
                      onClick={() =>
                        void run(async () => {
                          await del(`/cross-refs/${r.id}`);
                          await reload();
                        })
                      }
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Aucune référence.</Empty>
          )}
        </Card>
      </div>
      <Card
        title="Anomalies relevées"
        flush
        action={
          editable && (
            <Button kind="trait" onClick={() => setDialog('anomaly')}>
              Ajouter
            </Button>
          )
        }
      >
        {w.anomalies.length ? (
          <table className="tableau">
            <thead>
              <tr>
                <th>Description</th>
                <th>Effet</th>
                <th className="n">Montant (FCFA)</th>
                <th>Corrigée</th>
              </tr>
            </thead>
            <tbody>
              {w.anomalies.map((a) => (
                <tr key={a.id}>
                  <td>{a.description}</td>
                  <td>
                    {
                      {
                        RESULTAT: 'Résultat',
                        CAPITAUX: 'Capitaux propres',
                        PRESENTATION: 'Présentation',
                      }[a.effect]
                    }
                  </td>
                  <td className="n">{formatAmount(a.amount)}</td>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Corrigée : ${a.description}`}
                      className="size-4 accent-canard"
                      checked={a.corrected}
                      disabled={!editable || busy}
                      onChange={(e) => {
                        const corrected = e.target.checked;
                        void run(async () => {
                          await put(`/anomalies/${a.id}`, {
                            worksheetId: w.id,
                            description: a.description,
                            amount: a.amount,
                            effect: a.effect,
                            corrected,
                          });
                          await reload();
                        });
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>Aucune anomalie.</Empty>
        )}
      </Card>
      <Card
        title="Notes de revue"
        action={
          open &&
          !w.locked &&
          may('note.create') && (
            <Button kind="trait" onClick={() => setDialog('note')}>
              Nouvelle note
            </Button>
          )
        }
      >
        <NoteList notes={notes ?? []} onChange={refresh} />
      </Card>

      {dialog === 'reopen' && (
        <ReasonDialog
          title="Rouvrir la feuille"
          submit="Rouvrir et annuler les visas"
          onClose={() => setDialog(undefined)}
          onSubmit={async (reason) => {
            await post(`/worksheets/${w.id}/reopen`, { reason });
            await close();
          }}
        />
      )}
      {dialog === 'delete' && (
        <ReasonDialog
          title="Supprimer la feuille"
          submit="Supprimer définitivement"
          hint="Les diligences, réponses et anomalies de cette feuille sont supprimées avec elle. Leur contenu et le motif restent dans la piste d'audit."
          onClose={() => setDialog(undefined)}
          onSubmit={async (reason) => {
            // Les saisies en attente partent d'abord : rien ne doit s'enregistrer après la suppression.
            await Promise.allSettled([...flushes.current.values()].map((f) => f()));
            await del(`/worksheets/${w.id}`, { reason });
            notify('Feuille supprimée');
            await reloadMission();
            router.replace(`/missions/${mission.id}`);
          }}
        />
      )}
      {dialog === 'procedure' && (
        <Dialog title="Ajouter une diligence" onClose={() => setDialog(undefined)}>
          <Form
            submit="Ajouter"
            fields={[
              { name: 'label', label: 'Diligence', type: 'textarea', required: true, max: 1000 },
            ]}
            onSubmit={async (v) => {
              await post(`/worksheets/${w.id}/procedures`, v);
              await close();
            }}
          />
        </Dialog>
      )}
      {dialog === 'note' && (
        <Dialog title="Nouvelle note de revue" onClose={() => setDialog(undefined)}>
          <Form
            submit="Créer la note"
            fields={[
              { name: 'text', label: 'Note', type: 'textarea', required: true, max: 5000 },
              {
                name: 'assigneeId',
                label: 'Destinataire',
                type: 'select',
                options: mission.members.map((m) => [
                  m.userId,
                  `${m.fullName} (${ROLE_LABELS[m.role]})`,
                ]),
              },
            ]}
            onSubmit={async (v) => {
              await post('/notes', {
                worksheetId: w.id,
                text: v.text,
                assigneeId: v.assigneeId || null,
              });
              await close();
            }}
          />
        </Dialog>
      )}
      {dialog === 'anomaly' && (
        <Dialog title="Relever une anomalie" onClose={() => setDialog(undefined)}>
          <Form
            submit="Ajouter"
            initial={{ effect: 'RESULTAT' }}
            fields={[
              {
                name: 'description',
                label: 'Description',
                type: 'textarea',
                required: true,
                max: 2000,
              },
              {
                name: 'amount',
                label: 'Montant (FCFA)',
                type: 'amount',
                required: true,
                half: true,
              },
              {
                name: 'effect',
                label: 'Effet',
                type: 'select',
                required: true,
                half: true,
                options: [
                  ['RESULTAT', 'Résultat'],
                  ['CAPITAUX', 'Capitaux propres'],
                  ['PRESENTATION', 'Présentation'],
                ],
              },
            ]}
            onSubmit={async (v) => {
              await post('/anomalies', { ...v, worksheetId: w.id, corrected: false });
              await close();
            }}
          />
        </Dialog>
      )}
      {dialog === 'ref' && (
        <Dialog title="Ajouter une référence" onClose={() => setDialog(undefined)}>
          <Form
            submit="Ajouter"
            fields={[
              {
                name: 'targetWorksheetId',
                label: 'Feuille de travail',
                type: 'select',
                options: w.siblings.map((s) => [s.id, `${s.cycleCode} · ${s.title}`]),
              },
              { name: 'targetAccount', label: 'ou numéro de compte', max: 12 },
              { name: 'label', label: 'Précision', max: 200 },
            ]}
            onSubmit={async (v) => {
              await post(`/worksheets/${w.id}/cross-refs`, {
                targetWorksheetId: v.targetWorksheetId || null,
                targetAccount: v.targetAccount || null,
                label: v.label || null,
              });
              await close();
            }}
          />
        </Dialog>
      )}
    </div>
  );
}
