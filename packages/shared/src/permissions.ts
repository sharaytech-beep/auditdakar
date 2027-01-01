/** Matrice des droits, écrite UNE SEULE FOIS : l'API l'applique, l'interface s'en sert pour l'affichage. */
export const GLOBAL_ROLES = [
  'ADMIN_CABINET',
  'ASSOCIE',
  'CHEF_MISSION',
  'AUDITEUR',
  'REVISEUR_INDEPENDANT',
] as const;
export type GlobalRole = (typeof GLOBAL_ROLES)[number];
export const MISSION_ROLES = ['ASSOCIE', 'CHEF_MISSION', 'AUDITEUR', 'EQCR'] as const;
export type MissionRole = (typeof MISSION_ROLES)[number];

export const ROLE_LABELS: Record<GlobalRole | MissionRole, string> = {
  ADMIN_CABINET: 'Administrateur du cabinet',
  ASSOCIE: 'Associé signataire',
  CHEF_MISSION: 'Chef de mission',
  AUDITEUR: 'Auditeur',
  REVISEUR_INDEPENDANT: 'Réviseur indépendant (EQCR)',
  EQCR: 'Réviseur indépendant (EQCR)',
};

/** Droits à l'échelle du cabinet. */
export const GLOBAL_PERMISSIONS = {
  'cabinet.manage': ['ADMIN_CABINET'],
  'users.manage': ['ADMIN_CABINET'],
  'reference.manage': ['ADMIN_CABINET', 'ASSOCIE'],
  'audit.read': ['ADMIN_CABINET', 'ASSOCIE'],
  'entities.read': ['ASSOCIE', 'CHEF_MISSION', 'AUDITEUR', 'REVISEUR_INDEPENDANT'],
  'entities.write': ['ASSOCIE', 'CHEF_MISSION'],
  'missions.create': ['ASSOCIE', 'CHEF_MISSION'],
  /** Voir toutes les missions du cabinet ; les autres rôles ne voient que celles dont ils sont membres. */
  'missions.readAll': ['ASSOCIE'],
  'dashboard.cabinet': ['ASSOCIE'],
} as const satisfies Record<string, readonly GlobalRole[]>;
export type GlobalPermission = keyof typeof GLOBAL_PERMISSIONS;

/** Droits à l'intérieur d'une mission, selon le rôle DANS la mission. */
export const MISSION_PERMISSIONS = {
  'mission.read': ['ASSOCIE', 'CHEF_MISSION', 'AUDITEUR', 'EQCR'],
  'mission.manage': ['ASSOCIE', 'CHEF_MISSION'],
  'mission.close': ['ASSOCIE'],
  'mission.rollforward': ['ASSOCIE', 'CHEF_MISSION'],
  'mission.export': ['ASSOCIE', 'CHEF_MISSION'],
  'worksheet.write': ['ASSOCIE', 'CHEF_MISSION', 'AUDITEUR'],
  'worksheet.reopen': ['ASSOCIE'],
  'worksheet.delete': ['ASSOCIE', 'CHEF_MISSION'],
  'balance.import': ['ASSOCIE', 'CHEF_MISSION', 'AUDITEUR'],
  'document.write': ['ASSOCIE', 'CHEF_MISSION', 'AUDITEUR'],
  'document.delete': ['ASSOCIE', 'CHEF_MISSION'],
  'note.create': ['ASSOCIE', 'CHEF_MISSION', 'EQCR'],
  'note.reply': ['ASSOCIE', 'CHEF_MISSION', 'AUDITEUR', 'EQCR'],
  'visa.sign': ['ASSOCIE', 'CHEF_MISSION', 'AUDITEUR', 'EQCR'],
} as const satisfies Record<string, readonly MissionRole[]>;
export type MissionPermission = keyof typeof MISSION_PERMISSIONS;

/** admin : associé signataire qui gère aussi les comptes de son cabinet (D36). Il cumule les deux jeux de droits. */
export const can = (
  role: GlobalRole | null | undefined,
  p: GlobalPermission,
  admin = false,
): boolean => {
  const allowed = GLOBAL_PERMISSIONS[p] as readonly string[];
  return (!!role && allowed.includes(role)) || (admin && allowed.includes('ADMIN_CABINET'));
};
export const canInMission = (role: MissionRole | null | undefined, p: MissionPermission): boolean =>
  !!role && (MISSION_PERMISSIONS[p] as readonly string[]).includes(role);

/** Circuit de visas dans l'ordre d'apposition. */
export function visaCircuit(m: { visaLevels: number; eqcrRequired: boolean }): MissionRole[] {
  const circuit: MissionRole[] = ['AUDITEUR', 'CHEF_MISSION'];
  if (m.eqcrRequired) circuit.push('EQCR');
  if (m.visaLevels >= 3) circuit.push('ASSOCIE');
  return circuit;
}
