'use client';
import { Download, Eye, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { date, del, openDocument, uploadDocument } from '@/lib/api';
import type { DocumentRow } from '@/lib/types';
import { Badge, Button, ReasonDialog, useAction } from './ui';

const STATUS: Record<string, string> = {
  EN_ATTENTE: "En attente d'envoi",
  ANALYSE: 'Analyse en cours',
  REJETEE: 'Refusée',
};
export function UploadButton({
  missionId,
  target,
  onDone,
  label = 'Joindre une pièce',
}: {
  missionId: string;
  target: Parameters<typeof uploadDocument>[2];
  onDone: () => Promise<unknown>;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const { busy, run } = useAction();
  return (
    <>
      <input
        ref={input}
        type="file"
        className="hidden"
        tabIndex={-1}
        aria-label={label}
        accept=".pdf,.png,.jpg,.jpeg,.xlsx,.docx,.csv"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file)
            void run(
              () => uploadDocument(missionId, file, target).finally(onDone),
              'Pièce ajoutée',
            );
        }}
      />
      <Button kind="trait" disabled={busy} onClick={() => input.current?.click()}>
        <Upload size={14} aria-hidden />
        {busy ? 'Envoi…' : label}
      </Button>
    </>
  );
}
export function DocumentList({
  documents,
  canDelete,
  onChange,
}: {
  documents: DocumentRow[];
  canDelete: boolean;
  onChange: () => Promise<unknown>;
}) {
  const [removing, setRemoving] = useState<string>();
  const { run } = useAction();
  return (
    <ul className="divide-y divide-trait">
      {documents.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span>
            <span className="font-medium">{d.name}</span>
            {d.version > 1 && <span className="text-gris"> · version {d.version}</span>}
            <span className="block text-xs text-gris">
              {Math.max(1, Math.round(d.size / 1024))} Ko · {d.uploadedBy} · {date(d.createdAt)}
            </span>
          </span>
          {d.status === 'DISPONIBLE' ? (
            <span className="flex gap-3 text-canard">
              <button
                type="button"
                aria-label={`Aperçu de ${d.name}`}
                title="Aperçu"
                onClick={() => void run(() => openDocument(d.id, true))}
              >
                <Eye size={16} />
              </button>
              <button
                type="button"
                aria-label={`Télécharger ${d.name}`}
                title="Télécharger"
                onClick={() => void run(() => openDocument(d.id, false))}
              >
                <Download size={16} />
              </button>
              {canDelete && (
                <button
                  type="button"
                  aria-label={`Retirer ${d.name}`}
                  title="Retirer"
                  className="text-alerte"
                  onClick={() => setRemoving(d.id)}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </span>
          ) : (
            <Badge tone={d.status === 'REJETEE' ? 'alerte' : 'gris'}>{STATUS[d.status]}</Badge>
          )}
        </li>
      ))}
      {removing && (
        <ReasonDialog
          title="Retirer la pièce"
          submit="Retirer"
          onClose={() => setRemoving(undefined)}
          onSubmit={async (reason) => {
            await del(`/documents/${removing}`, { reason });
            setRemoving(undefined);
            await onChange();
          }}
        />
      )}
    </ul>
  );
}
