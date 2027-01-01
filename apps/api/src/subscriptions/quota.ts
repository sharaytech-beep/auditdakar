import { actor } from '../core/context';
import type { Tx } from '../core/db';

/** Message à afficher si la formule du cabinet n'admet pas un élément de plus ; null sinon. */
export async function quotaReached(tx: Tx, kind: 'users' | 'missions'): Promise<string | null> {
  const { plan } = await tx.cabinet.findUniqueOrThrow({
    where: { id: actor().cabinetId },
    include: { plan: true },
  });
  const max = kind === 'users' ? plan?.maxUsers : plan?.maxMissions;
  if (!plan || !max) return null;
  if ((await usage(tx))[kind] < max) return null;
  return kind === 'users'
    ? `La formule ${plan.name} est limitée à ${max} collaborateurs. Changez de formule pour en inviter d'autres`
    : `La formule ${plan.name} est limitée à ${max} missions par an. Votre administrateur peut changer de formule`;
}

/** Collaborateurs actifs ou invités, et missions ouvertes depuis le 1er janvier. */
export async function usage(tx: Tx) {
  const [members, invited, missions] = await Promise.all([
    tx.cabinetMember.count({ where: { active: true } }),
    tx.invitation.count({ where: { acceptedAt: null, expiresAt: { gt: new Date() } } }),
    tx.mission.count({
      where: { createdAt: { gte: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)) } },
    }),
  ]);
  return { users: members + invited, missions };
}
