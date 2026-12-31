'use client';
import { can, ROLE_LABELS, type GlobalPermission } from '@audit/shared';
import {
  BookOpen,
  Building2,
  FolderKanban,
  Gauge,
  LogOut,
  Menu,
  ScrollText,
  Settings2,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { State, useAction } from '@/components/ui';
import { post, useApi } from '@/lib/api';
import { MeContext } from '@/lib/me';
import type { Me } from '@/lib/types';

const LINKS: { href: string; label: string; icon: typeof Gauge; permission?: GlobalPermission }[] =
  [
    { href: '/tableau', label: 'Tableau de bord', icon: Gauge, permission: 'dashboard.cabinet' },
    { href: '/missions', label: 'Missions', icon: FolderKanban, permission: 'entities.read' },
    { href: '/clients', label: 'Clients et mandats', icon: Building2, permission: 'entities.read' },
    { href: '/referentiel', label: 'Référentiel', icon: BookOpen },
    {
      href: '/utilisateurs',
      label: 'Cabinet et utilisateurs',
      icon: Users,
      permission: 'users.manage',
    },
    { href: '/journal', label: "Piste d'audit", icon: ScrollText, permission: 'audit.read' },
  ];

export default function AppLayout({ children }: { children: ReactNode }) {
  const { data: me, error } = useApi<Me>('/auth/me');
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const { run } = useAction();
  if (error?.status === 401 && typeof window !== 'undefined') window.location.assign('/connexion');
  if (!me)
    return (
      <State data={undefined} error={error?.status === 401 ? undefined : error}>
        {null}
      </State>
    );
  const links = [
    ...(me.cabinetId ? LINKS.filter((l) => !l.permission || can(me.role, l.permission)) : []),
    ...(me.isPlatformAdmin ? [{ href: '/plateforme', label: 'Plateforme', icon: Settings2 }] : []),
  ];
  const cabinet = me.cabinets.find((c) => c.id === me.cabinetId);
  return (
    <MeContext.Provider value={me}>
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-white focus:p-3"
      >
        Aller au contenu
      </a>
      <div className="min-h-screen lg:grid lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="bg-canard-fonce text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
          <div className="flex items-center justify-between px-4 py-4">
            <p className="flex items-center gap-2 font-semibold">
              <ShieldCheck size={20} aria-hidden /> Audit
            </p>
            <button
              type="button"
              className="lg:hidden"
              aria-label="Menu"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              <Menu size={20} />
            </button>
          </div>
          <div className={`${open ? 'flex' : 'hidden'} flex-1 flex-col pb-4 lg:flex`}>
            {me.cabinets.length > 1 ? (
              <select
                aria-label="Cabinet"
                value={me.cabinetId ?? ''}
                onChange={(e) =>
                  void run(async () => {
                    await post('/auth/cabinet', { cabinetId: e.target.value });
                    window.location.assign('/missions');
                  })
                }
                className="mx-3 mb-3 rounded border border-white/20 bg-canard px-2 py-1.5"
              >
                {!me.cabinetId && <option value="">Choisir un cabinet</option>}
                {me.cabinets.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            ) : (
              cabinet && <p className="mb-3 px-4 text-xs text-white/70">{cabinet.name}</p>
            )}
            <nav aria-label="Navigation principale" className="flex-1">
              {links.map(({ href, label, icon: Icon }) => {
                const active = path.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-2.5 border-l-[3px] px-4 py-2.5 transition-colors ${active ? 'border-moutarde bg-canard font-medium' : 'border-transparent text-white/80 hover:bg-canard/60 hover:text-white'}`}
                  >
                    <Icon size={16} aria-hidden />
                    {label}
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-white/15 px-4 pt-3">
              <Link href="/compte" className="flex items-center gap-2 hover:underline">
                <UserRound size={16} aria-hidden />
                {me.fullName}
              </Link>
              <p className="mt-0.5 pl-6 text-xs text-white/60">
                {me.role ? ROLE_LABELS[me.role] : me.isPlatformAdmin ? 'Super administrateur' : ''}
              </p>
              <button
                type="button"
                className="mt-3 flex items-center gap-2 text-white/80 hover:text-white"
                onClick={() =>
                  void run(async () => {
                    await post('/auth/logout');
                    window.location.assign('/connexion');
                  })
                }
              >
                <LogOut size={16} aria-hidden />
                Se déconnecter
              </button>
            </div>
          </div>
        </aside>
        <main id="contenu" className="min-w-0 p-4 lg:p-6">
          {children}
        </main>
      </div>
    </MeContext.Provider>
  );
}
