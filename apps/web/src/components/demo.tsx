'use client';
import { ROLE_LABELS, type GlobalRole } from '@audit/shared';
import {
  ArrowRight,
  BadgeCheck,
  ClipboardList,
  Eye,
  PenLine,
  Play,
  Settings2,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { useApi } from '@/lib/api';
import { useAction } from './ui';

interface Options {
  demo: boolean;
  demoUrl: string | null;
  profiles: { key: string; fullName: string; role: GlobalRole | null; email: string }[];
}
export const useLoginOptions = () => useApi<Options>('/auth/options').data;

const ABOUT: Record<GlobalRole | 'PLATEFORME', [LucideIcon, string]> = {
  ASSOCIE: [BadgeCheck, 'Voit tout le cabinet et signe le dernier visa'],
  CHEF_MISSION: [ClipboardList, "Suit l'avancement et relit les feuilles"],
  AUDITEUR: [PenLine, 'Remplit les feuilles et pose le premier visa'],
  REVISEUR_INDEPENDANT: [Eye, 'Relit les missions qui demandent un second regard'],
  ADMIN_CABINET: [UsersRound, 'Gère les comptes, sans voir les dossiers'],
  PLATEFORME: [Settings2, 'Ouvre et suspend les cabinets'],
};

/** Démonstration : un clic sur un profil ouvre l'application avec ses droits. */
export function DemoProfiles({
  profiles,
  onEnter,
}: {
  profiles: Options['profiles'];
  onEnter: (key: string) => Promise<unknown>;
}) {
  const { busy, run } = useAction();
  return (
    <ul className="grid gap-2.5">
      {profiles.map((p, i) => {
        const [Icon, text] = ABOUT[p.role ?? 'PLATEFORME'];
        return (
          <li key={p.key} className="entree-courte" style={{ animationDelay: `${i * 60}ms` }}>
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(() => onEnter(p.key))}
              className="profil group flex w-full items-center gap-4 rounded-2xl border border-trait bg-white px-4 py-3 text-left disabled:opacity-60"
            >
              <span className="flex size-11 flex-none items-center justify-center rounded-xl bg-canard-clair text-canard transition-colors duration-200 group-hover:bg-canard group-hover:text-white">
                <Icon size={20} aria-hidden />
              </span>
              <span className="min-w-0 flex-1 leading-snug">
                <span className="block text-[0.95rem] font-semibold text-canard-fonce">
                  {p.role ? ROLE_LABELS[p.role] : 'Super administrateur'}
                </span>
                <span className="block truncate text-xs font-medium text-canard">{p.email}</span>
                <span className="block text-xs text-gris">{text}</span>
              </span>
              <ArrowRight
                size={18}
                aria-hidden
                className="flex-none text-gris transition-transform duration-200 group-hover:translate-x-1 group-hover:text-canard"
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** « Essayer la démo » : absent tant qu'aucune adresse de démonstration n'est réglée sur le serveur. */
export function DemoLink({ className }: { className: string }) {
  const url = useLoginOptions()?.demoUrl;
  if (!url) return null;
  return (
    <a href={`${url}/connexion`} className={className}>
      <Play size={15} aria-hidden /> Essayer la démo
    </a>
  );
}
