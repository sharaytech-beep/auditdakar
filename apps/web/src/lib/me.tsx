'use client';
import { can, type GlobalPermission } from '@audit/shared';
import { createContext, useContext } from 'react';
import type { Me } from './types';

export const MeContext = createContext<Me | null>(null);
export function useMe() {
  const me = useContext(MeContext);
  if (!me) throw new Error('useMe hors de la zone connectée');
  return { ...me, can: (p: GlobalPermission) => can(me.role, p, me.admin) };
}
