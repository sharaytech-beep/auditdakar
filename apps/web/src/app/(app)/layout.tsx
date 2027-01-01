'use client';
import { can, type GlobalPermission } from '@audit/shared';
import {
  BookOpen,
  Building2,
  ChevronsLeft,
  ClipboardCheck,
  CreditCard,
  FolderKanban,
  Gauge,
  Landmark,
  ListChecks,
  Menu,
  ScrollText,
  Settings2,
  Tags,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { MissionSearch } from '@/components/mission-search';
import { ProfileMenu } from '@/components/profile-menu';
import { SubscriptionNotice } from '@/components/subscription';
import { State, useAction } from '@/components/ui';
import { post, useApi } from '@/lib/api';
import { isActive, MISSION_FEATURES } from '@/lib/features';
import { MeContext } from '@/lib/me';
import type { Me, MissionRow } from '@/lib/types';

interface Entry {
  href: string;
  label: string;
  icon: typeof Gauge;
  permission?: GlobalPermission;
}
const PILOT: Entry[] = [
  { href: '/tableau', label: 'Tableau de bord', icon: Gauge, permission: 'dashboard.cabinet' },
  { href: '/missions', label: 'Missions', icon: FolderKanban, permission: 'entities.read' },
  { href: '/clients', label: 'Clients et mandats', icon: Building2, permission: 'entities.read' },
];
const CABINET: { label: string; links: Entry[] }[] = [
  {
    label: 'Référentiel SYSCOHADA',
    links: [
      { href: '/referentiel', label: 'Plan comptable et cycles', icon: BookOpen },
      { href: '/trames', label: "Trames d'audit", icon: ListChecks },
    ],
  },
  {
    label: 'Cabinet et sécurité',
    links: [
      {
        href: '/utilisateurs',
        label: 'Utilisateurs et rôles',
        icon: Users,
        permission: 'users.manage',
      },
      {
        href: '/abonnement',
        label: 'Abonnement',
        icon: CreditCard,
        permission: 'cabinet.manage',
      },
      { href: '/journal', label: "Piste d'audit", icon: ScrollText, permission: 'audit.read' },
    ],
  },
];
const ACCOUNT: Entry = { href: '/compte', label: 'Mon compte', icon: UserRound };
const PLATFORM: Entry[] = [
  { href: '/plateforme', label: 'Cabinets inscrits', icon: Settings2 },
  { href: '/plateforme/formules', label: 'Formules et paiement', icon: Tags },
];
const REGISTRATION: Entry = {
  href: '/activation',
  label: 'Dossier du cabinet',
  icon: ClipboardCheck,
};
const FOLDED = 'audit.menu.replie';
const LAST = 'audit.mission.derniere';

export default function AppLayout({ children }: { children: ReactNode }) {
  const { data: me, error } = useApi<Me>('/auth/me');
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [folded, setFolded] = useState(false);
  const { run } = useAction();
  const nav = useRef<HTMLElement>(null);
  useEffect(() => setFolded(localStorage.getItem(FOLDED) === '1'), []);
  // Mission du menu : celle qui est ouverte, sinon la dernière consultée, sinon la première en cours.
  const opened = /^\/missions\/([^/]+)/.exec(path)?.[1];
  const active = !!me?.cabinetId && me.cabinetStatus === 'ACTIF';
  const { data: missions } = useApi<MissionRow[]>(
    active && can(me.role, 'entities.read') ? '/missions' : null,
  );
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => {
    if (opened) localStorage.setItem(LAST, opened);
    setLast(opened ?? localStorage.getItem(LAST));
  }, [opened]);
  const mission =
    missions?.find((m) => m.id === (opened ?? last)) ??
    (opened ? undefined : (missions?.find((m) => m.status === 'EN_COURS') ?? missions?.[0]));
  const missionId = opened ?? mission?.id;
  // Cabinet pas encore activé : seuls son dossier et le compte de l'utilisateur sont ouverts.
  const router = useRouter();
  const waiting = !!me?.cabinetId && !active;
  const misplaced = waiting && path !== '/activation' && path !== '/compte';
  useEffect(() => {
    if (misplaced) router.replace('/activation');
  }, [misplaced, router]);
  // L'entrée active reste visible même quand le menu défile.
  useEffect(() => {
    nav.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [path, folded, me, mission]);

  if (error?.status === 401 && typeof window !== 'undefined') window.location.assign('/connexion');
  if (!me || misplaced)
    return (
      <div className="atelier min-h-screen p-6">
        <State data={undefined} error={error?.status === 401 ? undefined : error}>
          {null}
        </State>
      </div>
    );
  const allowed = (links: Entry[]) =>
    links
      .filter((l) => !l.permission || can(me.role, l.permission, me.admin))
      .map((l) => ({
        ...l,
        // « Missions » est la liste : à l'intérieur d'une mission, c'est la fonction ouverte qui est active.
        active:
          path === l.href ||
          (l.href !== '/missions' &&
            path.startsWith(`${l.href}/`) &&
            path !== '/plateforme/formules'),
      }));
  const base = `/missions/${missionId}`;
  const groups = [
    ...(waiting ? [{ label: 'Inscription', links: allowed([REGISTRATION]) }] : []),
    ...(active
      ? [
          { label: 'Pilotage', links: allowed(PILOT) },
          ...(missionId && can(me.role, 'entities.read')
            ? MISSION_FEATURES.map((g, i) => ({
                label: g.label,
                mission: i === 0,
                links: g.links.map((f) => ({
                  href: base + f.path,
                  label: f.label,
                  icon: f.icon,
                  active: isActive(f, base, path),
                })),
              }))
            : []),
          ...CABINET.map((g) => ({ label: g.label, links: allowed(g.links) })),
        ]
      : []),
    { label: 'Plateforme', links: me.isPlatformAdmin ? allowed(PLATFORM) : [] },
    // Dans un cabinet, « Mon compte » est déjà dans le menu du profil, en haut à droite.
    {
      label: 'Compte',
      links: allowed([...(active ? [] : [ACCOUNT])]),
    },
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
          className={`verre-menu fixed inset-y-2 left-2 z-40 flex w-64 flex-col overflow-hidden rounded-[1.4rem] transition-[width,transform,visibility] duration-300 ease-out lg:visible lg:inset-y-3 lg:left-3 lg:translate-x-0 ${folded ? 'lg:w-[68px]' : 'lg:w-64'} ${open ? '' : 'invisible -translate-x-[110%]'}`}
        >
          <div className="flex h-16 flex-none items-center gap-3 border-b border-white/70 px-4">
            <Logo className="size-9 flex-none" />
            <p className={`min-w-0 flex-1 leading-tight ${hide}`}>
              <span className="block text-[15px] font-semibold text-canard-fonce">Audit</span>
              <span className="block truncate text-[11px] text-gris" title={cabinet?.name}>
                {(me.cabinets.length === 1 && cabinet?.name) || 'SYSCOHADA révisé'}
              </span>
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
          {me.cabinets.length > 1 && (
            <div className="flex-none px-3 pt-3">
              <div
                title={cabinet?.name}
                className="flex items-center gap-2.5 rounded-xl bg-white/70 px-3 py-2.5 ring-1 ring-white"
              >
                <Landmark size={17} aria-hidden className="flex-none text-canard" />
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
              </div>
            </div>
          )}
          <nav
            ref={nav}
            aria-label="Navigation principale"
            className="defile flex-1 overflow-x-hidden overflow-y-auto px-2.5 pt-3"
          >
            {groups.map((g) => (
              <div
                key={g.label}
                className={`mb-2 ${folded ? 'lg:mb-2 lg:border-t lg:border-trait lg:pt-2 lg:first-of-type:border-0' : ''}`}
              >
                {'mission' in g && g.mission && mission && (
                  <Link
                    href={base}
                    onClick={() => setOpen(false)}
                    className={`mb-2 block rounded-r-xl border-l-[3px] border-moutarde bg-white/70 px-3 py-1.5 leading-tight hover:bg-white ${hide}`}
                  >
                    <span className="block text-[11px] text-gris">
                      Mission {mission.fiscalYear}
                    </span>
                    <span className="block truncate font-semibold text-canard-fonce">
                      {mission.entity}
                    </span>
                  </Link>
                )}
                <p className={`mb-0.5 px-3 text-[11px] font-medium text-gris ${hide}`}>{g.label}</p>
                <ul>
                  {g.links.map(({ href, label, icon: Icon, active }) => {
                    return (
                      <li key={href}>
                        <Link
                          href={href}
                          onClick={() => setOpen(false)}
                          title={folded ? label : undefined}
                          aria-label={folded ? label : undefined}
                          aria-current={active ? 'page' : undefined}
                          className={`entree-menu group flex items-center gap-3 rounded-xl px-3 py-1.5 text-[13px] transition-colors ${active ? 'pastille font-semibold text-white' : 'font-medium hover:bg-white/70 hover:text-canard-fonce'} ${folded ? 'lg:justify-center lg:px-0' : ''}`}
                        >
                          <Icon
                            size={18}
                            aria-hidden
                            className={`relative flex-none transition-transform duration-200 group-hover:scale-110 ${active ? 'text-moutarde-vif' : 'text-canard'}`}
                          />
                          <span
                            className={`relative truncate transition-[translate] duration-200 group-hover:translate-x-0.5 ${hide}`}
                          >
                            {label}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
          <div className="hidden flex-none border-t border-canard-nuit/10 p-1.5 lg:block">
            <button
              type="button"
              aria-label={folded ? 'Déplier le menu' : 'Replier le menu'}
              onClick={fold}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-gris transition-colors hover:bg-white/70 hover:text-canard-fonce"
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
          className={`transition-[padding] duration-300 ease-out ${folded ? 'lg:pl-[92px]' : 'lg:pl-[280px]'}`}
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
              {active && can(me.role, 'entities.read') ? (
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
            <SubscriptionNotice me={me} />
            {children}
          </main>
        </div>
      </div>
    </MeContext.Provider>
  );
}
