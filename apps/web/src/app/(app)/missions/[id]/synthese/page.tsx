'use client';
import { formatAmount, ROLE_LABELS } from '@audit/shared';
import { Download } from 'lucide-react';
import Link from 'next/link';
import { Badge, Card, Empty, Progress, State } from '@/components/ui';
import { useApi } from '@/lib/api';
import { useMission } from '@/lib/mission';
import type { Synthesis } from '@/lib/types';

export default function SynthesisPage() {
  const { mission, may } = useMission();
  const { data: s, error } = useApi<Synthesis>(`/missions/${mission.id}/synthesis`);
  const sheet = (id: string) => `/missions/${mission.id}/feuilles/${id}`;
  return (
    <State data={s} error={error}>
      {s && (
        <div className="space-y-4">
          {may('mission.export') && (
            <div className="flex justify-end gap-2">
              {(['pdf', 'xlsx'] as const).map((f) => (
                <a
                  key={f}
                  href={`/api/v1/missions/${mission.id}/synthesis/${f}`}
                  className="inline-flex items-center gap-1.5 rounded-md border border-trait bg-white px-3 py-2 font-medium hover:border-canard hover:text-canard"
                >
                  <Download size={14} aria-hidden />
                  {f === 'pdf' ? 'PDF' : 'Excel'}
                </a>
              ))}
            </div>
          )}
          <Card title="Anomalies relevées" flush>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-trait px-4 py-3">
              <span>
                Cumul non corrigé :{' '}
                <strong className="tabular-nums">{formatAmount(s.cumulative)} FCFA</strong>
              </span>
              <span className="text-gris">
                Seuil de signification : {formatAmount(s.thresholds.materiality)} FCFA
              </span>
              <Badge tone={s.exceeds ? 'alerte' : 'canard'}>
                {s.exceeds ? 'Seuil dépassé' : 'Sous le seuil'}
              </Badge>
            </div>
            {s.anomalies.length ? (
              <table className="tableau">
                <thead>
                  <tr>
                    <th>Feuille</th>
                    <th>Description</th>
                    <th className="n">Montant (FCFA)</th>
                    <th>Suite</th>
                  </tr>
                </thead>
                <tbody>
                  {s.anomalies.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <Link className="text-canard hover:underline" href={sheet(a.worksheetId)}>
                          {a.cycleCode} · {a.worksheet}
                        </Link>
                      </td>
                      <td>{a.description}</td>
                      <td className="n">{formatAmount(a.amount)}</td>
                      <td>
                        <Badge tone={a.retained ? 'moutarde' : 'gris'}>
                          {a.corrected ? 'Corrigée' : a.retained ? 'Retenue' : 'Insignifiante'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>Aucune anomalie relevée.</Empty>
            )}
          </Card>
          <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Avancement par cycle" flush>
              <table className="tableau">
                <tbody>
                  {mission.cycles.map((c) => (
                    <tr key={c.code}>
                      <td className="font-medium">{c.code}</td>
                      <td>{c.label}</td>
                      <td>
                        <Progress value={s.progress.cycles[c.code] ?? 0} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card
              title={`Visas manquants (${s.missingVisas.length} feuilles sur ${s.worksheets})`}
              flush
            >
              {s.missingVisas.length ? (
                <table className="tableau">
                  <thead>
                    <tr>
                      <th>Feuille</th>
                      <th>Visas</th>
                      <th>Prochain visa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.missingVisas.map((v) => (
                      <tr key={v.worksheetId}>
                        <td>
                          <Link className="text-canard hover:underline" href={sheet(v.worksheetId)}>
                            {v.cycleCode} · {v.worksheet}
                          </Link>
                        </td>
                        <td>
                          {v.done}/{v.total}
                        </td>
                        <td>{ROLE_LABELS[v.next]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <Empty>Tous les visas sont apposés.</Empty>
              )}
            </Card>
          </div>
          <Card title="Points ouverts" flush>
            {s.openNotes.length ? (
              <table className="tableau">
                <thead>
                  <tr>
                    <th>Feuille</th>
                    <th>Note</th>
                    <th>Destinataire</th>
                  </tr>
                </thead>
                <tbody>
                  {s.openNotes.map((n) => (
                    <tr key={n.id}>
                      <td>
                        <Link className="text-canard hover:underline" href={sheet(n.worksheetId)}>
                          {n.cycleCode} · {n.worksheet}
                        </Link>
                      </td>
                      <td>{n.text}</td>
                      <td>{n.assignee || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>Aucun point ouvert.</Empty>
            )}
          </Card>
        </div>
      )}
    </State>
  );
}
