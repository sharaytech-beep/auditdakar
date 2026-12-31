import { sha256 } from '../core/crypto';
import type { Tx } from '../core/db';

const canonical = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(canonical)
    : typeof v === 'bigint'
      ? v.toString()
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.entries(v)
              .sort(([a], [b]) => (a < b ? -1 : 1))
              .map(([k, x]) => [k, canonical(x)]),
          )
        : v;

/** Empreinte de tout ce qui est visé : textes, diligences, réponses, références, anomalies et pièces. */
export async function contentHash(tx: Tx, worksheetId: string): Promise<string> {
  const where = { worksheetId };
  const content = {
    sheet: await tx.worksheet.findUniqueOrThrow({
      where: { id: worksheetId },
      select: { cycleCode: true, title: true, objectives: true, findings: true, conclusion: true },
    }),
    procedures: await tx.procedure.findMany({
      where,
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      select: { id: true, label: true, status: true, comment: true, reference: true },
    }),
    answers: await tx.questionAnswer.findMany({
      where,
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      select: { id: true, label: true, answer: true, comment: true },
    }),
    refs: await tx.crossRef.findMany({
      where,
      orderBy: { id: 'asc' },
      select: { id: true, targetWorksheetId: true, targetAccount: true, label: true },
    }),
    anomalies: await tx.anomaly.findMany({
      where,
      orderBy: { id: 'asc' },
      select: { id: true, description: true, amount: true, effect: true, corrected: true },
    }),
    documents: await tx.document.findMany({
      where: { ...where, deletedAt: null, status: 'DISPONIBLE' },
      orderBy: { id: 'asc' },
      select: { id: true, name: true, sha256: true },
    }),
  };
  return sha256(JSON.stringify(canonical(content)));
}
