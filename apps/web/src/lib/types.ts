import type {
  CabinetStatus,
  GlobalRole,
  MissionRole,
  RichText,
  SubscriptionState,
} from '@audit/shared';

/** Formule d'abonnement ; les montants arrivent en texte. */
export interface Plan {
  id: string;
  name: string;
  description: string;
  monthlyPrice: string | null;
  yearlyPrice: string | null;
  maxUsers: number | null;
  maxMissions: number | null;
  onPremise: boolean;
  published: boolean;
}
export interface Subscription {
  state: SubscriptionState;
  endsAt: string | null;
}
export interface PaymentRow {
  id: string;
  months: number;
  amount: string;
  method: 'VIREMENT' | 'WAVE' | 'ORANGE_MONEY';
  reference: string;
  status: 'DECLARE' | 'CONFIRME' | 'REJETE';
  reason: string | null;
  createdAt: string;
  paidUntil: string | null;
  plan: { name: string };
}

export interface Me {
  id: string;
  email: string;
  fullName: string;
  isPlatformAdmin: boolean;
  mustChangePassword: boolean;
  totpEnabled: boolean;
  /** Démonstration publique, données fictives. */
  demo: boolean;
  cabinetId: string | null;
  role: GlobalRole | null;
  /** Associé signataire qui gère aussi les comptes du cabinet. */
  admin: boolean;
  cabinetStatus: CabinetStatus | null;
  subscription: Subscription | null;
  cabinets: { id: string; name: string; role: GlobalRole }[];
}
export interface Member {
  id: string;
  userId: string;
  role: GlobalRole;
  admin: boolean;
  active: boolean;
  fullName: string;
  email: string;
  twoFactor: 'TOTP' | 'EMAIL' | null;
}
export interface MissionRow {
  id: string;
  entity: string;
  fiscalYear: number;
  status: string;
  type: string;
  reportOn: string | null;
  partner: string;
  progress: number;
}
export interface SheetRow {
  id: string;
  title: string;
  locked: boolean;
  progress: number;
  visas: number[];
  openNotes: number;
}
export interface Mission {
  id: string;
  entityId: string;
  fiscalYear: number;
  status: string;
  startsOn: string;
  endsOn: string;
  planningOn: string | null;
  interimOn: string | null;
  finalOn: string | null;
  reportOn: string | null;
  materiality: string;
  planningMateriality: string;
  trivialThreshold: string;
  variationPercent: number;
  visaLevels: 2 | 3;
  eqcrRequired: boolean;
  closedAt: string | null;
  purgeAfter: string | null;
  myRole: MissionRole | null;
  circuit: MissionRole[];
  progress: number;
  nextMission: { id: string; fiscalYear: number } | null;
  entity: { name: string };
  mandate: { type: string };
  members: { userId: string; role: MissionRole; fullName: string }[];
  cycles: { code: string; label: string; progress: number; worksheets: SheetRow[] }[];
}
export interface Procedure {
  id: string;
  label: string;
  status: 'A_FAIRE' | 'FAIT' | 'NON_APPLICABLE' | 'CONSTAT';
  comment: string;
  reference: string;
}
export interface Answer {
  id: string;
  label: string;
  kind: 'OUI_NON' | 'TEXTE';
  answer: string | null;
  comment: string;
}
export interface DocumentRow {
  id: string;
  name: string;
  version: number;
  size: number;
  status: string;
  uploadedBy: string;
  createdAt: string;
}
export interface Anomaly {
  id: string;
  worksheetId: string;
  description: string;
  amount: string;
  effect: 'RESULTAT' | 'CAPITAUX' | 'PRESENTATION';
  corrected: boolean;
}
export interface Worksheet {
  id: string;
  missionId: string;
  cycleCode: string;
  title: string;
  objectives: string;
  findings: RichText;
  conclusion: RichText;
  version: number;
  locked: boolean;
  updatedAt: string;
  updatedByName: string | null;
  missionStatus: string;
  myRole: MissionRole | null;
  circuit: MissionRole[];
  procedures: Procedure[];
  answers: Answer[];
  documents: DocumentRow[];
  anomalies: Anomaly[];
  crossRefs: {
    id: string;
    targetAccount: string | null;
    label: string | null;
    target: { id: string; title: string; cycleCode: string } | null;
  }[];
  siblings: { id: string; title: string; cycleCode: string }[];
  visas: {
    id: string;
    level: number;
    role: MissionRole;
    userName: string;
    signedAt: string;
    revokedAt: string | null;
    revokedReason: string | null;
    intact: boolean | null;
  }[];
}
export interface Note {
  id: string;
  worksheetId: string;
  authorId: string;
  author: string;
  assignee: string | null;
  text: string;
  status: 'OUVERT' | 'REPONDU' | 'CLOTURE';
  remindedAt: string | null;
  createdAt: string;
  replies: { id: string; author: string; text: string; createdAt: string }[];
  worksheet: { title: string; cycleCode: string };
}
export interface LeadLine {
  account: string;
  label: string;
  current: string;
  previous: string;
  variation: string;
  variationBp: string | null;
  significant: boolean;
  cycleCode: string | null;
}
export interface Total {
  current: string;
  previous: string;
  variation: string;
  variationBp: string | null;
}
export interface Lead {
  groups: {
    code: string;
    label: string;
    lines: LeadLine[];
    total: Total;
    significant: number;
    comments: { account: string; text: string; worksheetId: string | null }[];
  }[];
  unmapped: LeadLine[];
  control: { ok: boolean; total: Total };
  hasCurrent: boolean;
  hasPrevious: boolean;
  thresholds: { amount: string; percent: number };
}
export interface Synthesis {
  thresholds: { materiality: string; planning: string; trivial: string };
  cumulative: string;
  exceeds: boolean;
  worksheets: number;
  anomalies: (Anomaly & { retained: boolean; worksheet: string; cycleCode: string })[];
  openNotes: {
    id: string;
    worksheetId: string;
    text: string;
    status: string;
    cycleCode: string;
    worksheet: string;
    assignee: string;
  }[];
  missingVisas: {
    worksheetId: string;
    cycleCode: string;
    worksheet: string;
    done: number;
    total: number;
    next: MissionRole;
  }[];
  progress: { total: number; cycles: Record<string, number> };
}
