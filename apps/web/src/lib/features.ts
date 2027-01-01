import {
  Archive,
  CalendarPlus,
  ChartColumn,
  ClipboardCheck,
  FileSpreadsheet,
  FolderLock,
  MessageSquareText,
  Paperclip,
  Table2,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';

export interface Feature {
  /** Suite de l'adresse après /missions/:id ; vide : le dossier annuel. */
  path: string;
  label: string;
  icon: LucideIcon;
}
/** Fonctions d'une mission dans l'ordre du travail, groupées comme dans l'appel d'offres. */
export const MISSION_FEATURES: { label: string; links: Feature[] }[] = [
  {
    label: 'Dossier de travail',
    links: [
      { path: '', label: 'Dossier annuel A1 à A13', icon: ClipboardCheck },
      { path: '/permanent', label: 'Dossier permanent', icon: FolderLock },
      { path: '/pieces', label: 'Pièces justificatives', icon: Paperclip },
    ],
  },
  {
    label: 'Comptabilité',
    links: [
      { path: '/balances', label: 'Balances', icon: FileSpreadsheet },
      { path: '/maitresses', label: 'Feuilles maîtresses', icon: Table2 },
    ],
  },
  {
    label: 'Révision',
    links: [
      { path: '/notes', label: 'Notes de revue', icon: MessageSquareText },
      { path: '/synthese', label: 'États de synthèse', icon: ChartColumn },
    ],
  },
  {
    label: 'Fin de mission',
    links: [
      { path: '/cloture', label: 'Clôture et export', icon: Archive },
      { path: '/report', label: 'Report N vers N+1', icon: CalendarPlus },
      { path: '/parametres', label: 'Équipe et seuils', icon: UsersRound },
    ],
  },
];
export const isActive = (feature: Feature, base: string, path: string) =>
  feature.path
    ? path.startsWith(base + feature.path)
    : path === base || path.startsWith(`${base}/feuilles`);
