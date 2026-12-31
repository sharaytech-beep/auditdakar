import { abs, variationBasisPoints } from './money';

export interface LeadLineInput {
  account: string;
  label: string;
  current: bigint;
  previous: bigint;
}
export interface LeadLine extends LeadLineInput {
  variation: bigint;
  variationBp: bigint | null;
  significant: boolean;
}
export interface Thresholds {
  /** Écart en valeur à partir duquel une ligne est significative (seuil de planification). */
  amount: bigint;
  /** Écart en centièmes de pour cent (1000 = 10 %). */
  basisPoints: bigint;
}

/** Significatif : la valeur ET le pourcentage dépassent leurs seuils. Un N-1 nul (n.s.) ne dépend que de la valeur. */
export function computeLeadLine(line: LeadLineInput, t: Thresholds): LeadLine {
  const variation = line.current - line.previous;
  const variationBp = variationBasisPoints(line.current, line.previous);
  const significant =
    variation !== 0n &&
    abs(variation) >= t.amount &&
    (variationBp === null || abs(variationBp) >= t.basisPoints);
  return { ...line, variation, variationBp, significant };
}

export function totalOf(lines: LeadLineInput[]) {
  const current = lines.reduce((s, l) => s + l.current, 0n);
  const previous = lines.reduce((s, l) => s + l.previous, 0n);
  return {
    current,
    previous,
    variation: current - previous,
    variationBp: variationBasisPoints(current, previous),
  };
}

/** Réunit les lignes de N et de N-1 par numéro de compte (solde signé : débit - crédit). */
export function mergeBalances(
  current: { account: string; label: string; balance: bigint }[],
  previous: { account: string; label: string; balance: bigint }[],
): LeadLineInput[] {
  const map = new Map<string, LeadLineInput>();
  for (const l of current)
    map.set(l.account, { account: l.account, label: l.label, current: l.balance, previous: 0n });
  for (const l of previous) {
    const existing = map.get(l.account);
    if (existing) existing.previous = l.balance;
    else
      map.set(l.account, { account: l.account, label: l.label, current: 0n, previous: l.balance });
  }
  return [...map.values()].sort((a, b) => a.account.localeCompare(b.account));
}
