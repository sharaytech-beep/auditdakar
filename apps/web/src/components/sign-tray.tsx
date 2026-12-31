'use client';
import { ROLE_LABELS, type MissionRole } from '@audit/shared';
import { ArrowRight, Check, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { date } from '@/lib/api';

export interface Awaiting {
  total: number;
  sheets: {
    id: string;
    missionId: string;
    entity: string;
    fiscalYear: number;
    cycleCode: string;
    title: string;
    openNotes: number;
    circuit: { role: MissionRole; name: string | null; signedAt: string | null }[];
  }[];
}

/** Les feuilles prêtes dont le prochain visa revient à la personne connectée : une pile, comme sur un bureau. */
export function SignTray({ data }: { data: Awaiting }) {
  const [at, setAt] = useState(0);
  const sheet = data.sheets[at] ?? data.sheets[0];
  if (!sheet)
    return (
      <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-trait bg-white p-6 text-center">
        <span className="flex size-11 items-center justify-center rounded-full bg-canard-clair text-canard">
          <Check size={22} aria-hidden />
        </span>
        <p className="font-medium text-canard-fonce">Aucune feuille n&apos;attend votre visa</p>
        <p className="max-w-xs text-gris">
          Elle apparaîtra ici dès que l&apos;équipe aura terminé et visé son travail.
        </p>
      </div>
    );
  const next = sheet.circuit.findIndex((c) => !c.signedAt);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="pile relative isolate mx-1.5">
        <article key={sheet.id} className="feuille tirer flex h-full flex-col p-5">
          <p className="truncate text-gris">
            {sheet.entity}, exercice {sheet.fiscalYear}
          </p>
          <h3 className="mt-0.5 text-lg leading-snug font-semibold text-canard-fonce">
            {sheet.cycleCode} · {sheet.title}
          </h3>
          <ol className="mt-5 mb-6 space-y-4">
            {sheet.circuit.map((c, i) => (
              <li key={c.role} className="flex items-center gap-3">
                <span
                  className={`flex size-6 flex-none items-center justify-center rounded-full ${c.signedAt ? 'bg-canard text-white' : i === next ? 'border-2 border-moutarde' : 'border border-dashed border-gris/50'}`}
                >
                  {c.signedAt && <Check size={14} strokeWidth={3} aria-hidden />}
                </span>
                <span className="min-w-0 flex-1 truncate">{ROLE_LABELS[c.role]}</span>
                <span className="text-right text-xs text-gris">
                  {c.signedAt
                    ? `${c.name?.split(' ')[0]}, ${date(c.signedAt)}`
                    : i === next
                      ? 'Votre visa'
                      : 'Ensuite'}
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
            <Link
              href={`/missions/${sheet.missionId}/feuilles/${sheet.id}`}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-canard px-4 font-semibold text-white transition-colors hover:bg-canard-fonce"
            >
              Ouvrir pour viser <ArrowRight size={16} aria-hidden />
            </Link>
            {sheet.openNotes > 0 && (
              <span className="flex items-center gap-1.5 text-xs text-gris">
                <MessageSquare size={14} aria-hidden />
                {sheet.openNotes > 1 ? `${sheet.openNotes} notes à clore` : 'Une note à clore'}
              </span>
            )}
          </div>
        </article>
      </div>
      <ul className="self-center">
        {data.sheets.map((s, i) => (
          <li key={s.id} className="border-b border-trait last:border-0">
            <button
              type="button"
              aria-pressed={s === sheet}
              onClick={() => setAt(i)}
              className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${s === sheet ? 'bg-canard-clair' : 'hover:bg-canard-clair/50'}`}
            >
              <span className="w-7 flex-none text-xs font-semibold text-canard">{s.cycleCode}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{s.title}</span>
                <span className="block truncate text-xs text-gris">{s.entity}</span>
              </span>
            </button>
          </li>
        ))}
        {data.total > data.sheets.length && (
          <li className="px-2.5 pt-2.5 text-xs text-gris">
            Les plus anciennes d&apos;abord, {data.total - data.sheets.length} de plus sur la carte
          </li>
        )}
      </ul>
    </div>
  );
}
