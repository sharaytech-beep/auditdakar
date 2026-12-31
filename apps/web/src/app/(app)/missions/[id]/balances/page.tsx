'use client';
import { formatAmount, type ColumnMapping } from '@audit/shared';
import { useRef, useState } from 'react';
import { Badge, Button, Card, Dialog, Empty, State, useAction } from '@/components/ui';
import { api, ApiError, dateTime, patch, post, useApi, waitJob } from '@/lib/api';
import { useMission } from '@/lib/mission';

type Period = 'N' | 'N1';
interface Balance {
  id: string;
  period: Period;
  version: number;
  isCurrent: boolean;
  fileName: string;
  totalDebit: string;
  createdAt: string;
  _count: { lines: number };
}
interface Preview {
  fileKey: string;
  header: string[];
  sample: string[][];
  rowCount: number;
  mapping: ColumnMapping | null;
  remembered: boolean;
}
interface Result {
  imported: boolean;
  lines: number;
  totalDebit: string;
  totalCredit: string;
  unmapped?: number;
  version?: number;
  issues: { level: string; row?: number; message: string }[];
  comparison?: {
    added: string[];
    removed: string[];
    changed: { account: string; before: string; after: string }[];
  } | null;
}
interface Line {
  id: string;
  account: string;
  label: string;
  debit: string;
  credit: string;
  cycleCode: string | null;
  manualCycle: boolean;
}

function Importer({ period, onDone }: { period: Period; onDone: () => Promise<unknown> }) {
  const { mission } = useMission();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState('');
  const [preview, setPreview] = useState<Preview>();
  const [map, setMap] = useState<Partial<ColumnMapping>>({});
  const [signed, setSigned] = useState(false);
  const [result, setResult] = useState<Result>();
  const { busy, run } = useAction();
  const read = (f: File) =>
    run(async () => {
      const form = new FormData();
      form.append('file', f);
      const p = await api<Preview>(`/missions/${mission.id}/balances/preview`, {
        method: 'POST',
        form,
      });
      setFile(f.name);
      setPreview(p);
      setMap(p.mapping ?? {});
      setSigned(p.mapping?.signed !== undefined);
      setResult(undefined);
    });
  const start = () =>
    run(async () => {
      const keys: (keyof ColumnMapping)[] = signed
        ? ['account', 'label', 'signed']
        : ['account', 'label', 'debit', 'credit'];
      if (keys.some((k) => map[k] === undefined))
        throw new ApiError(400, 'COLONNES', 'Indiquez toutes les colonnes');
      const { jobId } = await post<{ jobId: string }>(
        `/missions/${mission.id}/balances/${period}/import?${new URLSearchParams({ file: preview!.fileKey, name: file })}`,
        Object.fromEntries(keys.map((k) => [k, map[k]])),
      );
      setResult(await waitJob<Result>(jobId));
      await onDone();
    });
  const column = (key: keyof ColumnMapping, label: string) => (
    <label key={key} className="block text-xs font-medium text-gris">
      {label}
      <select
        className="champ mt-1 text-encre"
        value={map[key] ?? ''}
        onChange={(e) =>
          setMap({ ...map, [key]: e.target.value === '' ? undefined : Number(e.target.value) })
        }
      >
        <option value="">—</option>
        {preview!.header.map((h, i) => (
          <option key={i} value={i}>
            {h || `Colonne ${i + 1}`}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="space-y-4">
      <input
        ref={input}
        type="file"
        accept=".csv,.xlsx"
        className="hidden"
        tabIndex={-1}
        aria-label="Fichier de balance"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void read(f);
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          kind={preview ? 'trait' : 'plein'}
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {preview ? 'Changer de fichier' : 'Choisir un fichier .xlsx ou .csv'}
        </Button>
        {preview && (
          <span>
            {file} · {preview.rowCount} lignes{preview.remembered && ' · correspondance mémorisée'}
          </span>
        )}
      </div>
      {preview && !result && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {column('account', 'Compte')}
            {column('label', 'Intitulé')}
            {signed ? (
              column('signed', 'Solde (débit positif)')
            ) : (
              <>
                {column('debit', 'Débit')}
                {column('credit', 'Crédit')}
              </>
            )}
          </div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-canard"
              checked={signed}
              onChange={(e) => setSigned(e.target.checked)}
            />
            Le fichier contient une seule colonne de solde signé
          </label>
          <div className="overflow-x-auto rounded border border-trait">
            <table className="tableau">
              <thead>
                <tr>
                  {preview.header.map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.sample.map((r, i) => (
                  <tr key={i}>
                    {r.map((c, j) => (
                      <td key={j}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end">
            <Button disabled={busy} onClick={() => void start()}>
              {busy ? 'Import en cours…' : 'Importer'}
            </Button>
          </div>
        </>
      )}
      {result && (
        <div
          role="status"
          className={`rounded-md border p-4 ${result.imported ? 'border-canard bg-canard-clair' : 'border-alerte/40'}`}
        >
          <p className="font-medium">
            {result.imported
              ? `Balance importée (version ${result.version}) : ${result.lines} comptes, total ${formatAmount(result.totalDebit)} FCFA`
              : 'Balance refusée : rien n’a été enregistré'}
          </p>
          {!!result.unmapped && (
            <p className="mt-1">
              {result.unmapped} compte(s) sans cycle, à rattacher dans le tableau.
            </p>
          )}
          {result.comparison && (
            <p className="mt-1">
              Par rapport à la version précédente : {result.comparison.changed.length} solde(s)
              modifié(s), {result.comparison.added.length} compte(s) ajouté(s),{' '}
              {result.comparison.removed.length} supprimé(s).
            </p>
          )}
          {result.issues.length > 0 && (
            <ul className="mt-2 max-h-48 list-disc overflow-y-auto pl-5">
              {result.issues.map((x, i) => (
                <li key={i}>
                  {x.row ? `Ligne ${x.row} : ` : ''}
                  {x.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default function BalancesPage() {
  const { mission, open, may } = useMission();
  const [period, setPeriod] = useState<Period>('N');
  const [importing, setImporting] = useState(false);
  const list = useApi<Balance[]>(`/missions/${mission.id}/balances`);
  const lines = useApi<Line[]>(`/missions/${mission.id}/balances/${period}/lines`);
  const { run } = useAction();
  const write = open && may('balance.import');
  const versions = (list.data ?? []).filter((b) => b.period === period);
  const label = (p: Period) =>
    `${p === 'N' ? 'N' : 'N-1'} (${p === 'N' ? mission.fiscalYear : mission.fiscalYear - 1})`;
  const reload = () => Promise.all([list.reload(), lines.reload()]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Exercice"
          className="flex rounded-md border border-trait bg-white p-0.5"
        >
          {(['N', 'N1'] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
              className={`rounded px-4 py-1.5 ${period === p ? 'bg-canard font-medium text-white' : 'text-gris'}`}
            >
              {label(p)}
            </button>
          ))}
        </div>
        {write && (
          <Button onClick={() => setImporting(true)}>Importer la balance {label(period)}</Button>
        )}
      </div>
      {versions.length > 0 && (
        <Card title="Versions" flush>
          <table className="tableau">
            <thead>
              <tr>
                <th>Version</th>
                <th>Fichier</th>
                <th className="n">Comptes</th>
                <th className="n">Total débit = crédit</th>
                <th>Importée le</th>
              </tr>
            </thead>
            <tbody>
              {versions.map((v) => (
                <tr key={v.id}>
                  <td>
                    {v.version} {v.isCurrent && <Badge tone="canard">Active</Badge>}
                  </td>
                  <td>{v.fileName}</td>
                  <td className="n">{v._count.lines}</td>
                  <td className="n">{formatAmount(v.totalDebit)}</td>
                  <td>{dateTime(v.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <State data={lines.data} error={lines.error}>
        <Card title="Comptes et rattachement aux cycles" flush>
          {lines.data?.length ? (
            <table className="tableau">
              <thead>
                <tr>
                  <th>Compte</th>
                  <th>Intitulé</th>
                  <th className="n">Débit</th>
                  <th className="n">Crédit</th>
                  <th>Cycle</th>
                </tr>
              </thead>
              <tbody>
                {lines.data.map((l) => (
                  <tr key={l.id}>
                    <td className="tabular-nums">{l.account}</td>
                    <td>{l.label}</td>
                    <td className="n">{formatAmount(l.debit)}</td>
                    <td className="n">{formatAmount(l.credit)}</td>
                    <td className="whitespace-nowrap">
                      <select
                        aria-label={`Cycle du compte ${l.account}`}
                        disabled={!write}
                        className={`champ inline-block w-24 ${l.cycleCode ? '' : 'border-alerte'}`}
                        value={l.cycleCode ?? ''}
                        onChange={(e) => {
                          const cycleCode = e.target.value;
                          void run(async () => {
                            await patch(`/balance-lines/${l.id}`, { cycleCode });
                            await lines.reload();
                          }, 'Rattachement modifié');
                        }}
                      >
                        {!l.cycleCode && <option value="">À rattacher</option>}
                        {mission.cycles.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code}
                          </option>
                        ))}
                      </select>
                      {l.manualCycle && <span className="ml-2 text-xs text-gris">manuel</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>Aucune balance importée pour cet exercice.</Empty>
          )}
        </Card>
      </State>
      {importing && (
        <Dialog
          wide
          title={`Importer la balance ${label(period)}`}
          onClose={() => setImporting(false)}
        >
          <Importer period={period} onDone={reload} />
        </Dialog>
      )}
    </div>
  );
}
