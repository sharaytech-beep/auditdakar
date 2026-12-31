/** Montants en FCFA entiers (BigInt). Aucun flottant : une entrée non entière est refusée. */
export function parseAmount(input: unknown): bigint | null {
  if (typeof input === 'bigint') return input;
  if (typeof input === 'number') return Number.isSafeInteger(input) ? BigInt(input) : null;
  if (input === null || input === undefined) return 0n;
  let text = String(input).replace(/[\s\u00a0\u202f']/g, '');
  if (text === '' || text === '-') return 0n;
  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  // Séparateurs de milliers (1.234.567 ou 1,234,567), puis décimales nulles (1234,00).
  if (/^[+-]?\d{1,3}(\.\d{3})+(,0+)?$/.test(text)) text = text.replace(/\./g, '');
  else if (/^[+-]?\d{1,3}(,\d{3})+(\.0+)?$/.test(text)) text = text.replace(/,/g, '');
  text = text.replace(/[.,]0+$/, '');
  if (!/^[+-]?\d+$/.test(text)) return null;
  const value = BigInt(text.replace(/^\+/, ''));
  return negative ? -value : value;
}

/** 1234567 → « 1 234 567 » (espaces insécables). */
export function formatAmount(value: bigint | string | number): string {
  const n = BigInt(value);
  const digits = (n < 0n ? -n : n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return n < 0n ? `-${digits}` : digits;
}

export const abs = (n: bigint): bigint => (n < 0n ? -n : n);

/** Écart en centièmes de pour cent (1250 = 12,50 %), arrondi au plus proche ; null si N-1 est nul (« n.s. »). */
export function variationBasisPoints(current: bigint, previous: bigint): bigint | null {
  if (previous === 0n) return null;
  const base = abs(previous);
  const numerator = (current - previous) * 10000n;
  const sign = numerator < 0n ? -1n : 1n;
  return sign * ((abs(numerator) + base / 2n) / base);
}

export function formatPercent(bp: bigint | string | null): string {
  if (bp === null) return 'n.s.';
  const n = BigInt(bp);
  const a = abs(n);
  return `${n < 0n ? '-' : ''}${formatAmount(a / 100n)},${(a % 100n).toString().padStart(2, '0')}\u00a0%`;
}
