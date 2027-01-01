'use client';
import { ROLE_LABELS } from '@audit/shared';
import { ChevronDown, LogOut, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useAction } from '@/components/ui';
import { post } from '@/lib/api';
import type { Me } from '@/lib/types';

const ITEM = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 hover:bg-canard-clair';

export function ProfileMenu({ me }: { me: Me }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { run } = useAction();
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (
        e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  const initials = me.fullName
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={`Profil de ${me.fullName}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2.5 rounded-xl py-1 pr-2 pl-1 transition-colors hover:bg-white/80"
      >
        <span className="pastille flex size-9 items-center justify-center rounded-full text-xs font-semibold text-white ring-2 ring-white">
          {initials}
        </span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block font-semibold text-canard-fonce">{me.fullName}</span>
          <span className="block text-xs text-gris">
            {me.role
              ? `${ROLE_LABELS[me.role]}${me.admin ? ', administrateur' : ''}`
              : me.isPlatformAdmin
                ? 'Super administrateur'
                : ''}
          </span>
        </span>
        <ChevronDown
          size={15}
          aria-hidden
          className={`text-gris transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="flottant absolute top-12 right-0 z-40 w-56 p-1.5">
          <Link href="/compte" className={ITEM} onClick={() => setOpen(false)}>
            <UserRound size={16} aria-hidden className="text-canard" /> Mon compte
          </Link>
          <button
            type="button"
            className={`${ITEM} text-alerte`}
            onClick={() =>
              void run(async () => {
                await post('/auth/logout');
                window.location.assign('/connexion');
              })
            }
          >
            <LogOut size={16} aria-hidden /> Se déconnecter
          </button>
        </div>
      )}
    </div>
  );
}
