'use client';
import { PERMANENT_SECTIONS } from '@audit/shared';
import { useState } from 'react';
import { DocumentList, UploadButton } from '@/components/documents';
import {
  Badge,
  Button,
  Card,
  Dialog,
  Empty,
  Form,
  orNull,
  State,
  type FieldDef,
  type Values,
} from '@/components/ui';
import { date, post, put, useApi } from '@/lib/api';
import { useMission } from '@/lib/mission';
import type { DocumentRow } from '@/lib/types';

interface Item {
  id: string;
  section: keyof typeof PERMANENT_SECTIONS;
  title: string;
  description: string | null;
  documentDate: string | null;
  validFrom: string | null;
  validUntil: string | null;
  version: number;
  author: string;
  createdAt: string;
  documents: DocumentRow[];
}
type Current = Item & { expiry: 'EXPIRE' | 'BIENTOT' | null; history: Item[] };
const FIELDS: FieldDef[] = [
  {
    name: 'section',
    label: 'Section',
    type: 'select',
    required: true,
    options: Object.entries(PERMANENT_SECTIONS),
  },
  { name: 'title', label: 'Titre', required: true, max: 200 },
  { name: 'description', label: 'Description', type: 'textarea', max: 2000 },
  { name: 'documentDate', label: 'Date du document', type: 'date' },
  { name: 'validFrom', label: 'Valable à partir du', type: 'date', half: true },
  { name: 'validUntil', label: "Valable jusqu'au", type: 'date', half: true },
];
const body = (v: Values) => ({
  section: v.section,
  title: v.title,
  description: orNull(v.description),
  documentDate: orNull(v.documentDate),
  validFrom: orNull(v.validFrom),
  validUntil: orNull(v.validUntil),
});

export default function PermanentPage() {
  const { mission, open, may } = useMission();
  const { data, error, reload } = useApi<Current[]>(`/missions/${mission.id}/permanent`);
  const [editing, setEditing] = useState<Current | 'new'>();
  const write = open && may('worksheet.write');
  const done = async () => {
    setEditing(undefined);
    await reload();
  };
  return (
    <State data={data} error={error}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-gris">Commun à tous les exercices de {mission.entity.name}.</p>
        {write && <Button onClick={() => setEditing('new')}>Ajouter un élément</Button>}
      </div>
      <div className="space-y-4">
        {(Object.keys(PERMANENT_SECTIONS) as Item['section'][]).map((s) => {
          const items = (data ?? []).filter((i) => i.section === s);
          return (
            <Card key={s} title={PERMANENT_SECTIONS[s]}>
              {items.length ? (
                <ul className="divide-y divide-trait">
                  {items.map((i) => (
                    <li key={i.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-medium">
                            {i.title}{' '}
                            {i.expiry && (
                              <Badge tone={i.expiry === 'EXPIRE' ? 'alerte' : 'moutarde'}>
                                {i.expiry === 'EXPIRE' ? 'Expiré' : 'Expire bientôt'}
                              </Badge>
                            )}
                          </p>
                          <p className="text-xs text-gris">
                            Version {i.version} · {i.author} · {date(i.createdAt)}
                            {i.documentDate && ` · document du ${date(i.documentDate)}`}
                            {i.validUntil && ` · valable jusqu'au ${date(i.validUntil)}`}
                          </p>
                          {i.description && <p className="mt-1">{i.description}</p>}
                        </div>
                        {write && (
                          <div className="flex gap-2">
                            <UploadButton
                              missionId={mission.id}
                              target={{ permanentItemId: i.id }}
                              onDone={reload}
                            />
                            <Button kind="trait" onClick={() => setEditing(i)}>
                              Nouvelle version
                            </Button>
                          </div>
                        )}
                      </div>
                      <DocumentList
                        documents={i.documents.map((d) => ({
                          ...d,
                          uploadedBy: i.author,
                          createdAt: i.createdAt,
                        }))}
                        canDelete={write && may('document.delete')}
                        onChange={reload}
                      />
                      {i.history.length > 0 && (
                        <details className="mt-1 text-xs">
                          <summary className="text-canard">
                            {i.history.length} ancienne(s) version(s)
                          </summary>
                          <ul className="mt-1 space-y-1 text-gris">
                            {i.history.map((h) => (
                              <li key={h.id}>
                                Version {h.version} — {h.title}, {h.author}, {date(h.createdAt)}
                                <DocumentList
                                  documents={h.documents.map((d) => ({
                                    ...d,
                                    uploadedBy: h.author,
                                    createdAt: h.createdAt,
                                  }))}
                                  canDelete={false}
                                  onChange={reload}
                                />
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Aucun élément.</Empty>
              )}
            </Card>
          );
        })}
      </div>
      {editing && (
        <Dialog
          title={editing === 'new' ? 'Ajouter un élément' : 'Nouvelle version'}
          onClose={() => setEditing(undefined)}
        >
          <Form
            fields={FIELDS}
            submit="Enregistrer"
            initial={
              editing === 'new'
                ? {}
                : {
                    section: editing.section,
                    title: editing.title,
                    description: editing.description ?? '',
                    documentDate: editing.documentDate?.slice(0, 10) ?? '',
                    validFrom: editing.validFrom?.slice(0, 10) ?? '',
                    validUntil: editing.validUntil?.slice(0, 10) ?? '',
                  }
            }
            onCancel={() => setEditing(undefined)}
            onSubmit={async (v) => {
              await (editing === 'new'
                ? post(`/missions/${mission.id}/permanent`, body(v))
                : put(`/missions/${mission.id}/permanent/${editing.id}`, body(v)));
              await done();
            }}
          />
        </Dialog>
      )}
    </State>
  );
}
