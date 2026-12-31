'use client';
import { useState } from 'react';
import { NoteList } from '@/components/notes';
import { State } from '@/components/ui';
import { useApi } from '@/lib/api';
import { useMission } from '@/lib/mission';
import type { Note } from '@/lib/types';

export default function NotesPage() {
  const { mission, reload: reloadMission } = useMission();
  const [mine, setMine] = useState(false);
  const { data, error, reload } = useApi<Note[]>(
    `/missions/${mission.id}/notes${mine ? '?mine=1' : ''}`,
  );
  return (
    <>
      <label className="mb-3 flex items-center gap-2">
        <input
          type="checkbox"
          className="size-4 accent-canard"
          checked={mine}
          onChange={(e) => setMine(e.target.checked)}
        />
        Mes notes ouvertes seulement
      </label>
      <State data={data} error={error}>
        <NoteList
          link
          notes={data ?? []}
          onChange={() => Promise.all([reload(), reloadMission()])}
        />
      </State>
    </>
  );
}
