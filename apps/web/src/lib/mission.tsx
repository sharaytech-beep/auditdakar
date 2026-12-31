'use client';
import { canInMission, type MissionPermission } from '@audit/shared';
import { createContext, useContext } from 'react';
import type { Mission } from './types';

interface Value {
  mission: Mission;
  reload: () => Promise<void>;
}
export const MissionContext = createContext<Value | null>(null);
export function useMission() {
  const v = useContext(MissionContext);
  if (!v) throw new Error('useMission hors d’une mission');
  const open = v.mission.status === 'EN_COURS';
  return { ...v, open, may: (p: MissionPermission) => canInMission(v.mission.myRole, p) };
}
