'use client';
import { formatAmount, formatPercent } from '@audit/shared';
import { Download, MessageSquarePlus } from 'lucide-react';
import { Fragment, useState } from 'react';
import { Badge, Button, Card, Dialog, Empty, Form, State } from '@/components/ui';
import { put, useApi } from '@/lib/api';
import { useMission } from '@/lib/mission';
import type { Lead, Total } from '@/lib/types';

const Amounts = ({ t, strong }: { t: Total; strong?: boolean }) => (
  <>
    <td className="n">{formatAmount(t.current)}</td>
    <td className="n">{formatAmount(t.previous)}</td>
    <td className={`n ${strong ? 'font-semibold' : ''}`}>{formatAmount(t.variation)}</td>
    <td className={`n ${strong ? 'font-semibold' : ''}`}>{formatPercent(t.variationBp)}</td>
  </>
);
export default function LeadPage() {
  const { mission, open, may } = useMission();
  const { data, error, reload } = useApi<Lead>(`/missions/${mission.id}/lead-sheets`);
  const [only, setOnly] = useState(false);
  const [editing, setEditing] = useState<{
    cycle: string;
    account: string;
    text: string;
    worksheetId: string;
  }>();
  const write = open && may('worksheet.write');
  const sheets = mission.cycles.flatMap((c) =>
    c.worksheets.map((s): [string, string] => [s.id, `${c.code} · ${s.title}`]),
  );
  const groups = (data?.groups ?? [])
    .map((g) => ({ ...g, shown: only ? g.lines.filter((l) => l.significant) : g.lines }))
    .filter((g) => g.shown.length);
  return (
    <State data={data} error={error}>
      {data &&
        (!data.hasCurrent && !data.hasPrevious ? (
          <Card>
            <Empty>Importez d&apos;abord une balance dans l&apos;onglet « Balances ».</Empty>
          </Card>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <Badge tone={data.control.ok ? 'canard' : 'alerte'}>
                  {data.control.ok
                    ? 'Bouclage avec la balance : conforme'
                    : `Bouclage à revoir : ${data.unmapped.length} compte(s) non rattaché(s)`}
                </Badge>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4 accent-canard"
                    checked={only}
                    onChange={(e) => setOnly(e.target.checked)}
                  />
                  Seulement les écarts significatifs
                </label>
                <span className="text-xs text-gris">
                  Seuils : {formatAmount(data.thresholds.amount)} FCFA et {data.thresholds.percent}{' '}
                  %. Crédits en négatif.
                </span>
              </div>
              {may('mission.export') && (
                <div className="flex gap-2">
                  {(['xlsx', 'pdf'] as const).map((f) => (
                    <a
                      key={f}
                      href={`/api/v1/missions/${mission.id}/lead-sheets/export?format=${f}`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-trait bg-white px-3 py-2 font-medium hover:border-canard hover:text-canard"
                    >
                      <Download size={14} aria-hidden />
                      {f === 'xlsx' ? 'Excel' : 'PDF'}
                    </a>
                  ))}
                </div>
              )}
            </div>
            {!groups.length && (
              <Card>
                <Empty>Aucun écart significatif.</Empty>
              </Card>
            )}
            {groups.map((g) => {
              const comment = (account: string) => g.comments.find((c) => c.account === account);
              const edit = (account: string) =>
                setEditing({
                  cycle: g.code,
                  account,
                  text: comment(account)?.text ?? '',
                  worksheetId: comment(account)?.worksheetId ?? '',
                });
              return (
                <Card
                  key={g.code}
                  flush
                  title={`${g.code} · ${g.label}`}
                  action={
                    <span className="flex items-center gap-3 text-xs text-gris">
                      {g.significant > 0 && (
                        <Badge tone="moutarde">{g.significant} écart(s) significatif(s)</Badge>
                      )}
                      {write && (
                        <Button kind="lien" onClick={() => edit('')}>
                          Commenter le cycle
                        </Button>
                      )}
                    </span>
                  }
                >
                  {comment('')?.text && (
                    <p className="border-b border-trait bg-fond px-4 py-2 whitespace-pre-wrap">
                      {comment('')!.text}
                    </p>
                  )}
                  <table className="tableau">
                    <thead>
                      <tr>
                        <th>Compte</th>
                        <th>Intitulé</th>
                        <th className="n">N ({mission.fiscalYear})</th>
                        <th className="n">N-1 ({mission.fiscalYear - 1})</th>
                        <th className="n">Écart</th>
                        <th className="n">%</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {g.shown.map((l) => (
                        <Fragment key={l.account}>
                          <tr
                            className={
                              l.significant ? 'shadow-[inset_3px_0_0_var(--color-moutarde)]' : ''
                            }
                          >
                            <td className="tabular-nums">{l.account}</td>
                            <td>{l.label}</td>
                            <Amounts t={l} strong={l.significant} />
                            <td className="n">
                              {write && (
                                <button
                                  type="button"
                                  title="Commenter"
                                  aria-label={`Commenter le compte ${l.account}`}
                                  className="text-canard"
                                  onClick={() => edit(l.account)}
                                >
                                  <MessageSquarePlus size={15} />
                                </button>
                              )}
                            </td>
                          </tr>
                          {comment(l.account)?.text && (
                            <tr>
                              <td />
                              <td colSpan={6} className="text-xs whitespace-pre-wrap text-gris">
                                {comment(l.account)!.text}
                                {comment(l.account)!.worksheetId &&
                                  ` — voir ${sheets.find(([id]) => id === comment(l.account)!.worksheetId)?.[1] ?? 'la feuille liée'}`}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      ))}
                      <tr className="bg-fond font-semibold">
                        <td />
                        <td>Total du cycle</td>
                        <Amounts t={g.total} />
                        <td />
                      </tr>
                    </tbody>
                  </table>
                </Card>
              );
            })}
          </div>
        ))}
      {editing && (
        <Dialog
          title={
            editing.account
              ? `Commentaire du compte ${editing.account}`
              : `Commentaire du cycle ${editing.cycle}`
          }
          onClose={() => setEditing(undefined)}
        >
          <Form
            submit="Enregistrer"
            initial={{ text: editing.text, worksheetId: editing.worksheetId }}
            fields={[
              { name: 'text', label: "Commentaire d'analyse", type: 'textarea', max: 5000 },
              {
                name: 'worksheetId',
                label: 'Feuille de travail liée',
                type: 'select',
                options: sheets,
              },
            ]}
            onSubmit={async (v) => {
              await put(`/missions/${mission.id}/lead-sheets/${editing.cycle}/comment`, {
                account: editing.account,
                text: v.text,
                worksheetId: v.worksheetId || null,
              });
              setEditing(undefined);
              await reload();
            }}
          />
        </Dialog>
      )}
    </State>
  );
}
