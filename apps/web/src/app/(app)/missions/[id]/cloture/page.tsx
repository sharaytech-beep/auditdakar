'use client';
import { useState } from 'react';
import { Button, Card, Dialog, State, useAction } from '@/components/ui';
import { date, post, useApi, waitJob } from '@/lib/api';
import { useMission } from '@/lib/mission';

export default function ClosingPage() {
  const { mission: m, reload, open, may } = useMission();
  const { data, error } = useApi<{ blockers: string[] }>(`/missions/${m.id}/closing`);
  const [confirm, setConfirm] = useState<'close' | 'purge'>();
  const { busy, run } = useAction();
  const exporting = useAction();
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
