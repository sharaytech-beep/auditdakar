'use client';
import { formatAmount } from '@audit/shared';
import Link from 'next/link';
import { useState } from 'react';
import { Button, Card, Dialog, State, useAction } from '@/components/ui';
import { date, post, useApi, waitJob } from '@/lib/api';
import { useMission } from '@/lib/mission';
import type { Note, Synthesis } from '@/lib/types';

interface Report {
  missionId: string;
  already?: boolean;
  fiscalYear?: number;
  worksheets?: number;
  balanceLines?: number;
  notes?: number;
  anomalies?: number;
  members?: number;
}
export default function ClosingPage() {
  const { mission: m, reload, open, may } = useMission();
  const { data, error } = useApi<{ blockers: string[] }>(`/missions/${m.id}/closing`);
  const { data: notes } = useApi<Note[]>(`/missions/${m.id}/notes`);
  const { data: synthesis } = useApi<Synthesis>(`/missions/${m.id}/synthesis`);
  const [confirm, setConfirm] = useState<'close' | 'purge'>();
  const [picked, setPicked] = useState<string[]>([]);
  const [report, setReport] = useState<Report>();
  const { busy, run } = useAction();
  const exporting = useAction();
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const openNotes = (notes ?? []).filter((n) => n.status !== 'CLOTURE');
  const anomalies = (synthesis?.anomalies ?? []).filter((a) => !a.corrected);
  const purgeable =
    m.status === 'CLOTUREE' &&
    m.purgeAfter &&
    new Date(m.purgeAfter) < new Date() &&
    m.myRole === 'ASSOCIE';
  return (
    <State data={data} error={error}>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Clôture de la mission">
          {!open ? (
            <p>
              Clôturée le {date(m.closedAt)}. Conservation jusqu&apos;au {date(m.purgeAfter)}.
            </p>
          ) : (
            <div className="space-y-3">
              {data?.blockers.length ? (
                <>
                  <p>La clôture sera possible une fois ces points réglés :</p>
                  <ul className="list-disc pl-5">
                    {data.blockers.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>Toutes les feuilles sont visées et aucune note n&apos;est ouverte.</p>
              )}
              {may('mission.close') ? (
                <Button disabled={!!data?.blockers.length} onClick={() => setConfirm('close')}>
                  Clôturer la mission
                </Button>
              ) : (
                <p className="text-gris">La clôture revient à l&apos;associé signataire.</p>
              )}
            </div>
          )}
          {purgeable && (
            <Button kind="danger" className="mt-3" onClick={() => setConfirm('purge')}>
              Purger le dossier
            </Button>
          )}
        </Card>
        <Card title="Export du dossier">
          <p className="mb-3">
            Archive ZIP : feuilles en PDF, balances en Excel, pièces, visas, piste d&apos;audit et
            empreintes de contrôle.
          </p>
          {may('mission.export') && m.status !== 'PURGEE' ? (
            <Button
              kind="trait"
              disabled={exporting.busy}
              onClick={() =>
                void exporting.run(async () => {
                  const { jobId } = await post<{ jobId: string }>(`/missions/${m.id}/export`);
                  await waitJob(jobId);
                  window.location.assign((await post<{ url: string }>(`/jobs/${jobId}/link`)).url);
                }, 'Archive prête')
              }
            >
              {exporting.busy ? 'Préparation…' : "Préparer l'archive"}
            </Button>
          ) : (
            <p className="text-gris">Réservé au chef de mission et à l&apos;associé.</p>
          )}
        </Card>
        <div className="xl:col-span-2">
          <Card title={`Report vers l'exercice ${m.fiscalYear + 1}`}>
            {m.nextMission || report ? (
              <p>
                {report &&
                  !report.already &&
                  `Repris : ${report.worksheets} feuilles, ${report.balanceLines} comptes en N-1, ${report.members} membres, ${report.notes} note(s), ${report.anomalies} anomalie(s). `}
                <Link
                  className="font-medium text-canard hover:underline"
                  href={`/missions/${report?.missionId ?? m.nextMission!.id}`}
                >
                  Ouvrir la mission {m.fiscalYear + 1}
                </Link>
              </p>
            ) : may('mission.rollforward') ? (
              <div className="space-y-3">
                <p>
                  Les feuilles et diligences sont reprises et remises à zéro ; la balance{' '}
                  {m.fiscalYear} devient la balance N-1 ; le dossier permanent reste commun.
                </p>
                {(openNotes.length > 0 || anomalies.length > 0) && (
                  <fieldset className="space-y-1">
                    <legend className="mb-1 font-medium">Points à reporter</legend>
                    {openNotes.map((n) => (
                      <label key={n.id} className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          className="mt-0.5 size-4 accent-canard"
                          checked={picked.includes(n.id)}
                          onChange={() => toggle(n.id)}
                        />
                        Note · {n.text}
                      </label>
                    ))}
                    {anomalies.map((a) => (
                      <label key={a.id} className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          className="mt-0.5 size-4 accent-canard"
                          checked={picked.includes(a.id)}
                          onChange={() => toggle(a.id)}
                        />
                        Anomalie · {a.description} ({formatAmount(a.amount)} FCFA)
                      </label>
                    ))}
                  </fieldset>
                )}
                <Button
                  kind="trait"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const { jobId } = await post<{ jobId: string }>(
                        `/missions/${m.id}/roll-forward`,
                        {
                          noteIds: openNotes.map((n) => n.id).filter((x) => picked.includes(x)),
                          anomalyIds: anomalies.map((a) => a.id).filter((x) => picked.includes(x)),
                        },
                      );
                      setReport(await waitJob<Report>(jobId));
                      await reload();
                    }, 'Exercice suivant créé')
                  }
                >
                  {busy ? 'Création…' : `Créer l'exercice ${m.fiscalYear + 1}`}
                </Button>
              </div>
            ) : (
              <p className="text-gris">Réservé au chef de mission et à l&apos;associé.</p>
            )}
          </Card>
        </div>
      </div>
      {confirm === 'close' && (
        <Dialog title="Clôturer la mission ?" onClose={() => setConfirm(undefined)}>
          <p>Le dossier passera en lecture seule. Cette action ne peut pas être annulée.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button kind="trait" onClick={() => setConfirm(undefined)}>
              Annuler
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await post(`/missions/${m.id}/close`);
                  setConfirm(undefined);
                  await reload();
                }, 'Mission clôturée')
              }
            >
              Clôturer
            </Button>
          </div>
        </Dialog>
      )}
      {confirm === 'purge' && (
        <Dialog title="Purger le dossier ?" onClose={() => setConfirm(undefined)}>
          <p>
            La durée de conservation est écoulée. Feuilles, balances et pièces seront supprimées
            définitivement ; seule la piste d&apos;audit sera conservée.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button kind="trait" onClick={() => setConfirm(undefined)}>
              Annuler
            </Button>
            <Button
              kind="danger"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await post(`/missions/${m.id}/purge`);
                  setConfirm(undefined);
                  await reload();
                }, 'Dossier purgé')
              }
            >
              Supprimer définitivement
            </Button>
          </div>
        </Dialog>
      )}
    </State>
  );
}
