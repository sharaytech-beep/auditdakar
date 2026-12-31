'use client';
import { DocumentList } from '@/components/documents';
import { Badge, Card, Empty, State } from '@/components/ui';
import { useApi } from '@/lib/api';
import { useMission } from '@/lib/mission';
import type { DocumentRow } from '@/lib/types';

type Row = DocumentRow & {
  worksheetId: string | null;
  uploadedByName: string;
  deletedAt: string | null;
  deletedReason: string | null;
};
export default function DocumentsPage() {
  const { mission } = useMission();
  const { data, error, reload } = useApi<Row[]>(`/missions/${mission.id}/documents`);
  const sheets = mission.cycles.flatMap((c) =>
    c.worksheets.map((s) => ({ id: s.id, title: `${c.code} · ${s.title}` })),
  );
  const active = (data ?? []).filter((d) => !d.deletedAt);
  const groups = [{ id: null, title: 'Dossier permanent' }, ...sheets]
    .map((s) => ({ ...s, docs: active.filter((d) => d.worksheetId === s.id) }))
    .filter((g) => g.docs.length);
  const removed = (data ?? []).filter((d) => d.deletedAt);
  return (
    <State data={data} error={error}>
      <div className="space-y-4">
        <p className="text-gris">
          Les pièces s&apos;ajoutent depuis les feuilles de travail et le dossier permanent. Chaque
          ouverture est journalisée ; les liens expirent après 15 minutes.
        </p>
        {groups.length ? (
          groups.map((g) => (
            <Card key={g.id ?? 'permanent'} title={g.title}>
              <DocumentList
                documents={g.docs.map((d) => ({ ...d, uploadedBy: d.uploadedByName }))}
                canDelete={false}
                onChange={reload}
              />
            </Card>
          ))
        ) : (
          <Card>
            <Empty>Aucune pièce.</Empty>
          </Card>
        )}
        {removed.length > 0 && (
          <Card title="Pièces retirées">
            <ul className="space-y-1">
              {removed.map((d) => (
                <li key={d.id}>
                  {d.name} <Badge>Retirée</Badge>{' '}
                  <span className="text-gris">{d.deletedReason}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </State>
  );
}
