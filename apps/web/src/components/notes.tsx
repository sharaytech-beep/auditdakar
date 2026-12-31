'use client';
import Link from 'next/link';
import { dateTime, post } from '@/lib/api';
import { useMe } from '@/lib/me';
import { useMission } from '@/lib/mission';
import type { Note } from '@/lib/types';
import { Badge, Button, Empty, Form, useAction } from './ui';

const STATUS = {
  OUVERT: ['Ouvert', 'moutarde'],
  REPONDU: ['Répondu', 'canard'],
  CLOTURE: ['Clôturé', 'gris'],
} as const;
export function NoteList({
  notes,
  onChange,
  link,
}: {
  notes: Note[];
  onChange: () => Promise<unknown>;
  link?: boolean;
}) {
  const me = useMe();
  const { mission, open, may } = useMission();
  const { busy, run } = useAction();
  const act = (path: string, message: string) =>
    run(async () => {
      await post(path);
      await onChange();
    }, message);
  if (!notes.length) return <Empty>Aucune note de revue.</Empty>;
  return (
    <ul className="space-y-3">
      {notes.map((n) => {
        const [label, tone] = STATUS[n.status];
        const mine = n.authorId === me.id;
        return (
          <li key={n.id} className="rounded-md border border-trait p-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-gris">
              <Badge tone={tone}>{label}</Badge>
              {link && (
                <Link
                  className="text-canard hover:underline"
                  href={`/missions/${mission.id}/feuilles/${n.worksheetId}`}
                >
                  {n.worksheet.cycleCode} · {n.worksheet.title}
                </Link>
              )}
              <span>
                {n.author} · {dateTime(n.createdAt)}
                {n.assignee && ` · pour ${n.assignee}`}
              </span>
              {n.remindedAt && n.status !== 'CLOTURE' && (
                <span>Relancée le {dateTime(n.remindedAt)}</span>
              )}
            </div>
            <p className="mt-2 whitespace-pre-wrap">{n.text}</p>
            {n.replies.map((r) => (
              <div key={r.id} className="mt-2 border-l-2 border-canard-clair pl-3">
                <p className="text-xs text-gris">
                  {r.author} · {dateTime(r.createdAt)}
                </p>
                <p className="whitespace-pre-wrap">{r.text}</p>
              </div>
            ))}
            {open && n.status !== 'CLOTURE' && may('note.reply') && (
              <details className="mt-2">
                <summary className="text-canard">
                  Répondre{(mine || mission.myRole === 'ASSOCIE') && ' ou clôturer'}
                </summary>
                <div className="mt-2">
                  <Form
                    key={n.replies.length}
                    fields={[
                      {
                        name: 'text',
                        label: 'Réponse',
                        type: 'textarea',
                        required: true,
                        max: 5000,
                      },
                    ]}
                    submit="Répondre"
                    onSubmit={async (v) => {
                      await post(`/notes/${n.id}/replies`, v);
                      await onChange();
                    }}
                  />
                  <div className="mt-2 flex justify-end gap-2">
                    {mine && (
                      <Button
                        kind="trait"
                        disabled={busy}
                        onClick={() => void act(`/notes/${n.id}/remind`, 'Relance enregistrée')}
                      >
                        Relancer
                      </Button>
                    )}
                    {(mine || mission.myRole === 'ASSOCIE') && (
                      <Button
                        kind="trait"
                        disabled={busy}
                        onClick={() => void act(`/notes/${n.id}/close`, 'Note clôturée')}
                      >
                        Clôturer la note
                      </Button>
                    )}
                  </div>
                </div>
              </details>
            )}
          </li>
        );
      })}
    </ul>
  );
}
