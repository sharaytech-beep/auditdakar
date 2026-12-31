'use client';
import { can, type GlobalPermission } from '@audit/shared';
import {
  BookOpen,
  Building2,
  ChevronsLeft,
  FolderKanban,
  Gauge,
  Landmark,
  Menu,
  ScrollText,
  Settings2,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { MissionSearch } from '@/components/mission-search';
import { ProfileMenu } from '@/components/profile-menu';
import { State, useAction } from '@/components/ui';
import { post, useApi } from '@/lib/api';
import { MeContext } from '@/lib/me';
import type { Me } from '@/lib/types';

interface Entry {
  href: string;
  label: string;
  icon: typeof Gauge;
  permission?: GlobalPermission;
}
const GROUPS: { label: string; links: Entry[] }[] = [
  {
    label: 'Travail',
    links: [
      { href: '/tableau', label: 'Tableau de bord', icon: Gauge, permission: 'dashboard.cabinet' },
      { href: '/missions', label: 'Missions', icon: FolderKanban, permission: 'entities.read' },
      {
        href: '/clients',
        label: 'Clients et mandats',
        icon: Building2,
        permission: 'entities.read',
      },
    ],
  },
  {
    label: 'Cabinet',
    links: [
      { href: '/referentiel', label: 'Référentiel', icon: BookOpen },
      {
        href: '/utilisateurs',
        label: 'Cabinet et utilisateurs',
        icon: Users,
        permission: 'users.manage',
      },
      { href: '/journal', label: "Piste d'audit", icon: ScrollText, permission: 'audit.read' },
    ],
  },
];
const ACCOUNT: Entry = { href: '/compte', label: 'Mon compte', icon: UserRound };
const PLATFORM: Entry = { href: '/plateforme', label: 'Plateforme', icon: Settings2 };
const FOLDED = 'audit.menu.replie';

export default function AppLayout({ children }: { children: ReactNode }) {
  const { data: me, error } = useApi<Me>('/auth/me');
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [folded, setFolded] = useState(false);
  const { run } = useAction();
  const nav = useRef<HTMLElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  useEffect(() => setFolded(localStorage.getItem(FOLDED) === '1'), []);
  // La pastille glisse vers l'entrée active.
  useLayoutEffect(() => {
    const active = nav.current?.querySelector<HTMLElement>('[aria-current]');
    if (!pill.current) return;
    pill.current.style.opacity = active ? '1' : '0';
    if (!active) return;
    pill.current.style.height = `${active.offsetHeight}px`;
    pill.current.style.transform = `translateY(${active.offsetTop}px)`;
  }, [path, folded, me, open]);

  if (error?.status === 401 && typeof window !== 'undefined') window.location.assign('/connexion');
  if (!me)
    return (
      <div className="atelier min-h-screen p-6">
        <State data={undefined} error={error?.status === 401 ? undefined : error}>
          {null}
        </State>
      </div>
    );
  const groups = [
    ...(me.cabinetId
      ? GROUPS.map((g) => ({
          ...g,
          links: g.links.filter((l) => !l.permission || can(me.role, l.permission)),
        }))
      : []),
    { label: 'Compte', links: [...(me.isPlatformAdmin ? [PLATFORM] : []), ACCOUNT] },
  ].filter((g) => g.links.length);
  const cabinet = me.cabinets.find((c) => c.id === me.cabinetId);
  const fold = () => {
    localStorage.setItem(FOLDED, folded ? '0' : '1');
    setFolded(!folded);
  };
  const hide = folded ? 'lg:hidden' : '';
  return (
    <MeContext.Provider value={me}>
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-white focus:p-3"
      >
        Aller au contenu
      </a>
      <div className="atelier min-h-screen">
        {open && (
          <div
            aria-hidden
            className="fixed inset-0 z-30 bg-canard-nuit/35 backdrop-blur-sm lg:hidden"
            onClick={() => setOpen(false)}
          />
        )}
        <aside
          className={`verre-menu fixed inset-y-2 left-2 z-40 flex w-64 flex-col overflow-hidden rounded-[1.4rem] transition-[width,transform,visibility] duration-300 ease-out lg:visible lg:inset-y-3 lg:left-3 lg:translate-x-0 ${folded ? 'lg:w-[68px]' : 'lg:w-60'} ${open ? '' : 'invisible -translate-x-[110%]'}`}
        >
          <div className="flex h-16 flex-none items-center gap-3 border-b border-white/70 px-4">
            <Logo className="size-9 flex-none" />
            <p className={`min-w-0 flex-1 leading-tight ${hide}`}>
              <span className="block text-[15px] font-semibold text-canard-fonce">Audit</span>
              <span className="block truncate text-[11px] text-gris">SYSCOHADA révisé</span>
            </p>
            <button
              type="button"
              aria-label="Fermer le menu"
              className="p-1 text-gris lg:hidden"
              onClick={() => setOpen(false)}
            >
              <X size={20} />
            </button>
          </div>
          {(cabinet || me.cabinets.length > 1) && (
            <div className="flex-none px-3 pt-3">
              <div
                title={cabinet?.name}
                className="flex items-center gap-2.5 rounded-xl bg-white/70 px-3 py-2.5 ring-1 ring-white"
              >
                <Landmark size={17} aria-hidden className="flex-none text-canard" />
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
                    className={`w-full min-w-0 bg-transparent font-medium ${hide}`}
                  >
                    {!me.cabinetId && <option value="">Choisir un cabinet</option>}
                    {me.cabinets.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className={`truncate font-medium ${hide}`}>{cabinet?.name}</span>
                )}
              </div>
            </div>
          )}
          <nav
            ref={nav}
            aria-label="Navigation principale"
            className="relative flex-1 overflow-x-hidden overflow-y-auto px-2.5 py-4"
          >
            <span
              ref={pill}
              aria-hidden
              className="pastille absolute top-0 right-2.5 left-2.5 rounded-xl opacity-0 transition-[transform,height] duration-300 ease-out"
            />
            {groups.map((g) => (
              <div key={g.label} className="mb-5">
                <p className={`mb-1.5 px-3 text-xs font-medium text-gris ${hide}`}>{g.label}</p>
                <ul className="space-y-0.5">
                  {g.links.map(({ href, label, icon: Icon }) => {
                    const active = path === href || path.startsWith(`${href}/`);
                    return (
                      <li key={href}>
                        <Link
                          href={href}
                          onClick={() => setOpen(false)}
                          title={folded ? label : undefined}
                          aria-label={folded ? label : undefined}
                          aria-current={active ? 'page' : undefined}
                          className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] transition-colors ${active ? 'font-semibold text-white' : 'font-medium hover:bg-white/70 hover:text-canard-fonce'} ${folded ? 'lg:justify-center lg:px-0' : ''}`}
                        >
                          <Icon
                            size={18}
                            aria-hidden
                            className={`relative flex-none transition-transform duration-200 group-hover:scale-110 ${active ? '' : 'text-canard'}`}
                          />
                          <span className={`relative truncate ${hide}`}>{label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
          <div className="hidden flex-none border-t border-canard-nuit/10 p-2.5 lg:block">
            <button
              type="button"
              aria-label={folded ? 'Déplier le menu' : 'Replier le menu'}
              onClick={fold}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-gris transition-colors hover:bg-white/70 hover:text-canard-fonce"
            >
              <ChevronsLeft
                size={18}
                aria-hidden
                className={`flex-none transition-transform duration-300 ${folded ? 'rotate-180' : ''}`}
              />
              <span className={hide}>Replier le menu</span>
            </button>
          </div>
        </aside>
        <div
          className={`transition-[padding] duration-300 ease-out ${folded ? 'lg:pl-[92px]' : 'lg:pl-[264px]'}`}
        >
          <header className="barre sticky top-0 z-20 flex h-16 items-center gap-3 px-3 lg:px-6">
            <button
              type="button"
              aria-label="Ouvrir le menu"
              aria-expanded={open}
              className="rounded-xl p-2 text-canard-fonce hover:bg-white/80 lg:hidden"
              onClick={() => setOpen(true)}
            >
              <Menu size={20} />
            </button>
            <div className="min-w-0 flex-1">
              {me.cabinetId && can(me.role, 'entities.read') ? (
                <MissionSearch />
              ) : (
                <p className="truncate font-medium text-canard-fonce">
                  {cabinet ? 'Administration du cabinet' : 'Administration de la plateforme'}
                </p>
              )}
            </div>
            {me.demo && (
              <a
                href="/connexion"
                title="Données fictives, remises à neuf chaque nuit"
                className="flex min-h-9 flex-none items-center gap-2 rounded-full border border-moutarde bg-white px-3 text-xs font-medium"
              >
                <span>
                  Démo<span className="hidden sm:inline">, changer de profil</span>
                </span>
              </a>
            )}
            <ProfileMenu me={me} />
          </header>
          <main id="contenu" className="min-w-0 p-4 lg:px-6 lg:py-5">
            {children}
          </main>
        </div>
      </div>
    </MeContext.Provider>
  );
}
