import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { context } from './context';

export type Tx = Prisma.TransactionClient;
type Scope = '' | 'auth' | 'platform';

/**
 * Seul accès à la base. Chaque opération s'exécute dans une transaction qui positionne d'abord le cabinet et
 * l'utilisateur pour la RLS. Le client Prisma brut est privé : aucun service ne peut contourner ce contexte.
 */
@Injectable()
export class Db implements OnModuleDestroy {
  private readonly client = new PrismaClient();

  onModuleDestroy() {
    return this.client.$disconnect();
  }

  /** Données du cabinet courant. */
  tenant<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    const a = context().actor;
    if (!a?.cabinetId) throw new Error('Aucun cabinet dans le contexte');
    return this.run('', a.cabinetId, a.userId, fn);
  }
  /** Comptes, sessions et invitations uniquement (aucune donnée de dossier). */
  auth<T>(
    fn: (tx: Tx) => Promise<T>,
    as: { cabinetId?: string | null; userId?: string | null } = {},
  ): Promise<T> {
    return this.run('auth', as.cabinetId ?? null, as.userId ?? context().actor?.userId ?? null, fn);
  }
  /** Administration de la plateforme : cabinets et invitations, sans accès aux dossiers. */
  platform<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    if (!context().actor?.isPlatformAdmin)
      throw new Error("Réservé à l'administrateur de la plateforme");
    return this.run('platform', null, context().actor!.userId, fn);
  }
  async ping(): Promise<void> {
    await this.client.$queryRaw`SELECT 1`;
  }

  private run<T>(
    scope: Scope,
    cabinetId: string | null,
    userId: string | null,
    fn: (tx: Tx) => Promise<T>,
  ): Promise<T> {
    const { ip, agent } = context();
    return this.client.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.cabinet_id', ${cabinetId ?? ''}, true), set_config('app.user_id', ${userId ?? ''}, true),
          set_config('app.scope', ${scope}, true), set_config('app.ip', ${ip}, true), set_config('app.agent', ${agent}, true)`;
        return fn(tx);
      },
      { maxWait: 10_000, timeout: 60_000 },
    );
  }
}

/** Événement de la piste d'audit qui n'est pas une écriture de table (connexion, téléchargement, export…). */
export async function auditEvent(
  tx: Tx,
  action: string,
  object: { type: string; id?: string | null; missionId?: string | null },
  details: Record<string, unknown> = {},
): Promise<void> {
  await tx.$executeRaw`SELECT audit_event(${action}, ${object.type}, ${object.id ?? null}, ${object.missionId ?? null}::uuid, ${JSON.stringify(details)}::jsonb)`;
}
