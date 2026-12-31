import { NotFoundException } from '@nestjs/common';
import { can, canInMission, type MissionPermission, type MissionRole } from '@audit/shared';
import { actor } from '../core/context';
import type { Tx } from '../core/db';
import { conflict, forbidden } from '../core/http';

/**
 * Contrôle d'accès à une mission. Hors équipe : « introuvable », sauf pour l'associé, qui lit toutes les missions du
 * cabinet et peut en gérer l'équipe. Les écritures sont refusées sur une mission clôturée (doublé par un trigger).
 */
export async function missionAccess(
  tx: Tx,
  missionId: string,
  permission: MissionPermission = 'mission.read',
) {
  const a = actor();
  const mission = await tx.mission.findUnique({
    where: { id: missionId },
    include: { members: true, entity: true, mandate: true },
  });
  const role =
    (mission?.members.find((m) => m.userId === a.userId)?.role as MissionRole | undefined) ?? null;
  const readsAll = can(a.role, 'missions.readAll');
  if (!mission || (!role && !readsAll)) throw new NotFoundException();
  const allowed =
    canInMission(role, permission) ||
    (readsAll && (permission === 'mission.read' || permission === 'mission.manage'));
  if (!allowed) throw forbidden('Votre rôle dans cette mission ne permet pas cette action');
  if (
    permission !== 'mission.read' &&
    permission !== 'mission.export' &&
    permission !== 'mission.rollforward' &&
    mission.status !== 'EN_COURS'
  )
    throw conflict('MISSION_CLOTUREE', 'Mission clôturée : lecture seule');
  return { mission, role };
}

export async function worksheetAccess(
  tx: Tx,
  worksheetId: string,
  permission: MissionPermission = 'mission.read',
) {
  const worksheet = await tx.worksheet.findUnique({ where: { id: worksheetId } });
  if (!worksheet) throw new NotFoundException();
  return { worksheet, ...(await missionAccess(tx, worksheet.missionId, permission)) };
}

/** Noms des collaborateurs, pour l'affichage. */
export async function userNames(
  tx: Tx,
  ids: (string | null | undefined)[],
): Promise<Record<string, string>> {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  const users = await tx.user.findMany({
    where: { id: { in: unique } },
    select: { id: true, fullName: true },
  });
  return Object.fromEntries(users.map((u) => [u.id, u.fullName]));
}
export const day = (d?: string | null) => (d ? new Date(`${d}T00:00:00Z`) : null);
