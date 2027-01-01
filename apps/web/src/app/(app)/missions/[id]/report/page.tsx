'use client';
import { formatAmount } from '@audit/shared';
import Link from 'next/link';
import { useState } from 'react';
import { Button, Card, useAction } from '@/components/ui';
import { post, useApi, waitJob } from '@/lib/api';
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
export default function RollForwardPage() {
  const { mission: m, reload, may } = useMission();
  const { data: notes } = useApi<Note[]>(`/missions/${m.id}/notes`);
  const { data: synthesis } = useApi<Synthesis>(`/missions/${m.id}/synthesis`);
  const [picked, setPicked] = useState<string[]>([]);
  const [report, setReport] = useState<Report>();
  const { busy, run } = useAction();
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const openNotes = (notes ?? []).filter((n) => n.status !== 'CLOTURE');
  const anomalies = (synthesis?.anomalies ?? []).filter((a) => !a.corrected);
  return (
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
            Les feuilles et diligences sont reprises et remises à zéro ; la balance {m.fiscalYear}{' '}
            devient la balance N-1 ; le dossier permanent reste commun.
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
                const { jobId } = await post<{ jobId: string }>(`/missions/${m.id}/roll-forward`, {
                  noteIds: openNotes.map((n) => n.id).filter((x) => picked.includes(x)),
                  anomalyIds: anomalies.map((a) => a.id).filter((x) => picked.includes(x)),
                });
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
  );
}
