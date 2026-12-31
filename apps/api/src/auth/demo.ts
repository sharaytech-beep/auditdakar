import type { GlobalRole } from '@audit/shared';

/** Cabinet et profils fictifs. Les adresses en .test n'existent pas : aucun message ne peut y partir. */
export const DEMO_CABINET_ID = 'de300000-0000-4000-8000-000000000001';
export interface DemoPerson {
  key: string;
  fullName: string;
  /** null : super administrateur de la plateforme, sans cabinet. */
  role: GlobalRole | null;
}
export const DEMO_PEOPLE: (DemoPerson & { role: GlobalRole })[] = [
  { key: 'associe', fullName: 'Moussa Exemple', role: 'ASSOCIE' },
  { key: 'chef', fullName: 'Fatou Exemple', role: 'CHEF_MISSION' },
  { key: 'auditeur', fullName: 'Ibrahima Exemple', role: 'AUDITEUR' },
  { key: 'eqcr', fullName: 'Mariama Exemple', role: 'REVISEUR_INDEPENDANT' },
  { key: 'admin', fullName: 'Awa Exemple', role: 'ADMIN_CABINET' },
];
export const DEMO_OPERATOR: DemoPerson = {
  key: 'plateforme',
  fullName: 'Ousmane Exemple',
  role: null,
};
export const demoEmail = (key: string) => `${key}@demo.test`;
export const demoProfiles = () =>
  [...DEMO_PEOPLE, DEMO_OPERATOR].map((p) => ({ ...p, email: demoEmail(p.key) }));
