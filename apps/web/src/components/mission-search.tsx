'use client';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { useApi } from '@/lib/api';
import type { MissionRow } from '@/lib/types';

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Accès direct à une mission par le nom du client ou l'exercice (Ctrl + K). */
export function MissionSearch() {
  const { data } = useApi<MissionRow[]>('/missions');
  const router = useRouter();
  const list = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  useEffect(() => {
    const focus = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', focus);
    return () => window.removeEventListener('keydown', focus);
  }, []);
  const words = plain(text).split(/\s+/).filter(Boolean);
  const found = (data ?? [])
    .filter((m) => words.every((w) => plain(`${m.entity} ${m.fiscalYear}`).includes(w)))
    .slice(0, 7);
  const go = (m: MissionRow | undefined) => {
    if (!m) return;
    router.push(`/missions/${m.id}`);
    setText('');
    setOpen(false);
    input.current?.blur();
  };
  return (
    <div className="relative w-full max-w-md">
      <Search
        size={17}
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-canard"
      />
      <input
        ref={input}
        type="text"
        role="combobox"
        aria-label="Rechercher une mission"
        aria-expanded={open}
        aria-controls={list}
        aria-activedescendant={open && found[at] ? `${list}-${at}` : undefined}
        placeholder="Rechercher une mission…"
        autoComplete="off"
        className="h-10 w-full rounded-xl border border-trait bg-white/80 pr-4 pl-10 transition-shadow outline-none focus:border-canard focus:ring-4 focus:ring-canard/10 sm:pr-20"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setAt(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') input.current?.blur();
          if (e.key === 'Enter') go(found[at]);
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const step = e.key === 'ArrowDown' ? 1 : -1;
            setAt((at + step + found.length) % Math.max(1, found.length));
          }
        }}
      />
      <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-md bg-fond px-1.5 py-0.5 font-sans text-[11px] text-gris sm:block">
        Ctrl K
      </kbd>
      {open && (
        <ul
          id={list}
          role="listbox"
          aria-label="Missions"
          className="flottant absolute top-12 right-0 left-0 z-40 p-1.5"
        >
          {found.map((m, i) => (
            <li
              key={m.id}
              id={`${list}-${i}`}
              role="option"
              aria-selected={i === at}
              onMouseEnter={() => setAt(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                go(m);
              }}
              className={`flex cursor-pointer justify-between gap-3 rounded-lg px-3 py-2.5 ${i === at ? 'bg-canard-clair text-canard-fonce' : ''}`}
            >
              <span className="truncate font-medium">{m.entity}</span>
              <span className="text-gris tabular-nums">{m.fiscalYear}</span>
            </li>
          ))}
          {!found.length && (
            <li className="px-3 py-2.5 text-gris">
              {data ? 'Aucune mission trouvée' : 'Chargement…'}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
