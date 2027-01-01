import type { CabinetStatus } from '@audit/shared';

export const STATUS_TONES: Record<CabinetStatus, 'gris' | 'moutarde' | 'canard' | 'alerte'> = {
  DOSSIER: 'gris',
  EN_ANALYSE: 'moutarde',
  COMPLEMENT: 'gris',
  ACTIF: 'canard',
  REFUSE: 'alerte',
};
