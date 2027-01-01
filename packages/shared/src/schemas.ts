import { z } from 'zod';
import { GLOBAL_ROLES, MISSION_ROLES } from './permissions';
import { PAYMENT_METHODS } from './subscription';

const text = (max: number) => z.string().trim().min(1, 'Champ obligatoire').max(max);
const optional = (max: number) => z.string().trim().max(max).nullish();
export const isoDate = z.iso.date('Date invalide (AAAA-MM-JJ)');
/** Montant FCFA positif, transmis en texte pour ne jamais passer par un flottant. */
export const amount = z.string().regex(/^\d{1,18}$/, 'Montant entier en FCFA attendu');
export const uuid = z.uuid();
export const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Adresse e-mail invalide').max(254));

export const newPassword = z
  .string()
  .min(12, 'Le mot de passe doit contenir au moins 12 caractères')
  .max(128, 'Le mot de passe est trop long');

/** États membres de l'OHADA. */
export const COUNTRIES: Record<string, string> = {
  SN: 'Sénégal',
  BJ: 'Bénin',
  BF: 'Burkina Faso',
  CM: 'Cameroun',
  CF: 'Centrafrique',
  KM: 'Comores',
  CG: 'Congo',
  CD: 'Congo (RDC)',
  CI: "Côte d'Ivoire",
  GA: 'Gabon',
  GN: 'Guinée',
  GW: 'Guinée-Bissau',
  GQ: 'Guinée équatoriale',
  ML: 'Mali',
  NE: 'Niger',
  TD: 'Tchad',
  TG: 'Togo',
};

// --- Connexion et compte
export const demoEntrySchema = z.strictObject({ profile: z.string().regex(/^[a-z]{1,20}$/) });
export const loginSchema = z.strictObject({ email, password: z.string().min(1).max(128) });
export const secondFactorSchema = z.strictObject({
  method: z.enum(['totp', 'email', 'backup']),
  code: z.string().trim().min(6).max(20),
});
export const totpConfirmSchema = z.strictObject({
  code: z.string().regex(/^\d{6}$/, 'Code à 6 chiffres attendu'),
});
export const acceptInvitationSchema = z.strictObject({
  token: z.string().min(32).max(128),
  fullName: text(120),
  password: newPassword,
});
const planId = z.string().regex(/^[A-Z][A-Z_]{1,29}$/, 'Formule inconnue');
/** Inscription libre d'un cabinet : rien n'est créé tant que l'adresse e-mail n'est pas confirmée. */
export const signupSchema = z.strictObject({
  name: text(160),
  orderNumber: text(60),
  country: z.enum(Object.keys(COUNTRIES) as [string], 'Pays de l’espace OHADA attendu'),
  email,
  /** Associé signataire : il gère les comptes et travaille aussi sur les dossiers. */
  partner: z.boolean().default(false),
  planId: planId.nullish(),
});
export const confirmSignupSchema = acceptInvitationSchema.extend({
  token: z.string().min(32).max(2000),
});
export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(128),
  newPassword,
});
export const selectCabinetSchema = z.strictObject({ cabinetId: uuid });

// --- Cabinets et utilisateurs
export const createCabinetSchema = z.strictObject({
  name: text(160),
  orderNumber: optional(60),
  country: z.string().regex(/^[A-Z]{2}$/, 'Code pays à 2 lettres'),
  address: optional(300),
  adminEmail: email,
});
export const updateCabinetSchema = z.strictObject({
  name: text(160),
  orderNumber: optional(60),
  address: optional(300),
  retentionYears: z.number().int().min(10, 'Conservation de 10 ans au minimum').max(30),
});
export const inviteSchema = z.strictObject({ email, role: z.enum(GLOBAL_ROLES) });
export const updateMemberSchema = z
  .strictObject({
    role: z.enum(GLOBAL_ROLES),
    active: z.boolean(),
    /** Gère aussi les comptes du cabinet. */
    admin: z.boolean().default(false),
  })
  .refine((m) => !m.admin || m.role === 'ASSOCIE', {
    message: 'Seul un associé signataire peut gérer les comptes en plus de ses dossiers',
    path: ['admin'],
  });

// --- Dossier d'inscription et abonnement
/** Enregistré au fur et à mesure : tout est facultatif jusqu'à l'envoi du dossier. */
export const registrationSchema = z.strictObject({
  name: text(160),
  orderNumber: optional(60),
  taxId: optional(60),
  tradeRegister: optional(60),
  address: optional(300),
  phone: optional(40),
  signatoryName: optional(120),
  planId: planId.nullish(),
});
export const registrationDecisionSchema = z
  .strictObject({
    decision: z.enum(['ACTIVER', 'COMPLEMENT', 'REFUSER']),
    message: optional(1000),
  })
  .refine((d) => d.decision === 'ACTIVER' || (d.message ?? '').length >= 10, {
    message: 'Expliquez votre décision au cabinet (10 caractères au minimum)',
    path: ['message'],
  });
const limit = z.number().int().min(1, 'Limite de 1 au minimum').max(100_000).nullable();
export const planSchema = z.strictObject({
  name: text(60),
  description: z.string().trim().max(300),
  /** Vide : tarif sur demande. */
  monthlyPrice: amount.nullable(),
  yearlyPrice: amount.nullable(),
  maxUsers: limit,
  maxMissions: limit,
  onPremise: z.boolean(),
  published: z.boolean(),
});
export const paymentSchema = z.strictObject({
  planId,
  months: z.union([z.literal(1), z.literal(12)]),
  method: z.enum(PAYMENT_METHODS),
  reference: text(120),
});
export const paymentDecisionSchema = z
  .strictObject({ accept: z.boolean(), reason: optional(500) })
  .refine((d) => d.accept || (d.reason ?? '').length >= 10, {
    message: 'Indiquez le motif du refus (10 caractères au minimum)',
    path: ['reason'],
  });
/** Accord particulier fixé par l'administrateur de la plateforme. */
export const cabinetSubscriptionSchema = z.strictObject({
  planId: planId.nullable(),
  paidUntil: isoDate.nullable(),
});
export const platformSettingsSchema = z.strictObject({
  paymentInstructions: z.string().trim().max(2000),
});

// --- Référentiel
export const cycleRuleSchema = z.strictObject({
  prefix: z.string().regex(/^[1-9]\d{0,7}$/, 'Préfixe de compte invalide'),
  cycleCode: z.string().regex(/^A([1-9]|1[0-3])$/, 'Cycle A1 à A13 attendu'),
});

/** Trame propre au cabinet ; de même cycle et même titre qu'une trame standard, elle la remplace. */
export const templateSchema = z.strictObject({
  cycleCode: cycleRuleSchema.shape.cycleCode,
  title: text(200),
  objectives: z.string().trim().max(5000),
  procedures: z.array(text(1000)).min(1, 'Au moins une diligence').max(100),
  questions: z
    .array(z.strictObject({ label: text(1000), kind: z.enum(['OUI_NON', 'TEXTE']) }))
    .max(100),
});

// --- Clients, mandats, missions
export const entitySchema = z.strictObject({
  name: text(200),
  legalForm: optional(40),
  rccm: optional(60),
  taxId: optional(60),
  sector: optional(120),
  address: optional(300),
  managers: optional(500),
  contactName: optional(120),
  contactEmail: email.nullish().or(z.literal('')),
  groupName: optional(160),
});
export const mandateSchema = z
  .strictObject({
    type: z.enum(['LEGAL', 'CONTRACTUEL']),
    appointedOn: isoDate,
    appointedBy: optional(160),
    firstYear: z.number().int().min(2000).max(2100),
    lastYear: z.number().int().min(2000).max(2100),
    coAuditor: optional(160),
  })
  .refine((m) => m.lastYear >= m.firstYear, {
    path: ['lastYear'],
    message: 'Le dernier exercice précède le premier',
  });
const missionFields = {
  startsOn: isoDate,
  endsOn: isoDate,
  planningOn: isoDate.nullish(),
  interimOn: isoDate.nullish(),
  finalOn: isoDate.nullish(),
  reportOn: isoDate.nullish(),
  materiality: amount,
  planningMateriality: amount,
  trivialThreshold: amount,
  /** Seuil d'écart en % (10 = 10 %). */
  variationPercent: z.number().int().min(0).max(1000),
  visaLevels: z.union([z.literal(2), z.literal(3)]),
  eqcrRequired: z.boolean(),
};
interface MissionRange {
  startsOn: string;
  endsOn: string;
  materiality: string;
  planningMateriality: string;
  trivialThreshold: string;
}
const missionRules = (m: MissionRange, ctx: z.RefinementCtx) => {
  if (m.endsOn <= m.startsOn)
    ctx.addIssue({
      code: 'custom',
      path: ['endsOn'],
      message: "La fin de l'exercice doit suivre son début",
    });
  const amounts = [m.materiality, m.planningMateriality, m.trivialThreshold];
  if (!amounts.every((a) => /^\d{1,18}$/.test(a))) return;
  if (BigInt(m.planningMateriality) > BigInt(m.materiality))
    ctx.addIssue({
      code: 'custom',
      path: ['planningMateriality'],
      message: 'Doit être inférieur ou égal au seuil de signification',
    });
  if (BigInt(m.trivialThreshold) > BigInt(m.planningMateriality))
    ctx.addIssue({
      code: 'custom',
      path: ['trivialThreshold'],
      message: 'Doit être inférieur ou égal au seuil de planification',
    });
};
export const createMissionSchema = z
  .strictObject({
    mandateId: uuid,
    fiscalYear: z.number().int().min(2000).max(2100),
    ...missionFields,
  })
  .superRefine(missionRules);
export const updateMissionSchema = z.strictObject(missionFields).superRefine(missionRules);
export const missionMemberSchema = z.strictObject({ userId: uuid, role: z.enum(MISSION_ROLES) });

// --- Dossier permanent
export const PERMANENT_SECTIONS = {
  STATUTS: 'Statuts',
  ORGANIGRAMME: 'Organigramme',
  CONTRATS: 'Contrats clés',
  PROCES_VERBAUX: "Procès-verbaux d'assemblées",
  AUTRES: 'Autres documents permanents',
} as const;
export const permanentItemSchema = z
  .strictObject({
    section: z.enum(Object.keys(PERMANENT_SECTIONS) as [keyof typeof PERMANENT_SECTIONS]),
    title: text(200),
    description: optional(2000),
    documentDate: isoDate.nullish(),
    validFrom: isoDate.nullish(),
    validUntil: isoDate.nullish(),
  })
  .refine((i) => !i.validFrom || !i.validUntil || i.validUntil >= i.validFrom, {
    path: ['validUntil'],
    message: 'La fin de validité précède le début',
  });

// --- Feuilles de travail
/** Texte riche volontairement limité : paragraphes et listes de texte brut, donc aucun HTML à nettoyer. */
export const richTextSchema = z.strictObject({
  blocks: z
    .array(
      z.strictObject({
        type: z.enum(['p', 'h', 'li']),
        text: z.string().max(5000),
        bold: z.boolean().optional(),
      }),
    )
    .max(300),
});
export type RichText = z.infer<typeof richTextSchema>;
export const worksheetSchema = z.strictObject({
  version: z.number().int().min(1),
  objectives: z.string().max(5000),
  findings: richTextSchema,
  conclusion: richTextSchema,
});
export const createWorksheetSchema = z.strictObject({
  cycleCode: cycleRuleSchema.shape.cycleCode,
  title: text(200),
  objectives: z.string().max(5000).default(''),
});
export const procedureSchema = z.strictObject({
  status: z.enum(['A_FAIRE', 'FAIT', 'NON_APPLICABLE', 'CONSTAT']),
  comment: z.string().max(5000),
  reference: z.string().max(200),
});
export const addProcedureSchema = z.strictObject({ label: text(1000) });
export const answerSchema = z.strictObject({
  answer: z.string().max(2000).nullable(),
  comment: z.string().max(5000),
});
export const crossRefSchema = z
  .strictObject({
    targetWorksheetId: uuid.nullish(),
    targetAccount: z
      .string()
      .regex(/^\d{2,12}$/)
      .nullish(),
    label: optional(200),
  })
  .refine(
    (r) => !!r.targetWorksheetId !== !!r.targetAccount,
    'Choisissez une feuille ou un compte',
  );
export const anomalySchema = z.strictObject({
  worksheetId: uuid,
  description: text(2000),
  amount,
  effect: z.enum(['RESULTAT', 'CAPITAUX', 'PRESENTATION']),
  corrected: z.boolean(),
});

// --- Balances
export const balanceMappingSchema = z
  .strictObject({
    account: z.number().int().min(0).max(100),
    label: z.number().int().min(0).max(100),
    debit: z.number().int().min(0).max(100).optional(),
    credit: z.number().int().min(0).max(100).optional(),
    signed: z.number().int().min(0).max(100).optional(),
  })
  .refine(
    (m) => m.signed !== undefined || (m.debit !== undefined && m.credit !== undefined),
    'Choisissez débit et crédit, ou le solde signé',
  );
export const balancePeriod = z.enum(['N', 'N1']);
export const lineCycleSchema = z.strictObject({ cycleCode: cycleRuleSchema.shape.cycleCode });
export const leadCommentSchema = z.strictObject({
  /** Vide : commentaire du cycle entier. */
  account: z.string().regex(/^\d{0,12}$/),
  text: z.string().max(5000),
  worksheetId: uuid.nullish(),
});

// --- Pièces
export const DOCUMENT_TYPES: Record<string, string[]> = {
  'application/pdf': ['pdf'],
  'image/png': ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['xlsx'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'],
  'text/csv': ['csv'],
};
export const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;
export const reasonSchema = z.strictObject({
  reason: z.string().trim().min(10, 'Motif de 10 caractères au minimum').max(1000),
});

// --- Notes et visas
export const reviewNoteSchema = z.strictObject({
  worksheetId: uuid,
  procedureId: uuid.nullish(),
  assigneeId: uuid.nullish(),
  text: text(5000),
});
export const noteReplySchema = z.strictObject({ text: text(5000) });

// --- Report
export const rollForwardSchema = z.strictObject({
  noteIds: z.array(uuid).max(500),
  anomalyIds: z.array(uuid).max(500),
});
export const auditQuerySchema = z.object({
  missionId: uuid.optional(),
  userId: uuid.optional(),
  action: z.string().max(60).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  page: z.coerce.number().int().min(1).default(1),
});
