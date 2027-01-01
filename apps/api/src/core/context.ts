import { AsyncLocalStorage } from 'node:async_hooks';
import type { GlobalRole } from '@audit/shared';

export interface Actor {
  userId: string;
  sessionId?: string;
  cabinetId: string | null;
  role: GlobalRole | null;
  /** Associé signataire qui gère aussi les comptes du cabinet. */
  admin?: boolean;
  isPlatformAdmin: boolean;
}
export interface RequestContext {
  ip: string;
  agent: string;
  actor?: Actor;
}
/** Contexte de la requête (ou de la tâche de fond) : seule source du cabinet et de l'utilisateur courants. */
export const requestContext = new AsyncLocalStorage<RequestContext>();
export const context = (): RequestContext => requestContext.getStore() ?? { ip: '', agent: '' };
export function actor(): Actor & { cabinetId: string } {
  const a = context().actor;
  if (!a?.cabinetId) throw new Error('Aucun cabinet dans le contexte');
  return a as Actor & { cabinetId: string };
}
