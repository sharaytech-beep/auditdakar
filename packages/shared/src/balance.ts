import { parseAmount } from './money';

export interface ColumnMapping {
  account: number;
  label: number;
  debit?: number;
  credit?: number;
  /** Solde signé (débit positif), à la place des colonnes débit et crédit. */
  signed?: number;
}
export interface BalanceLine {
  account: string;
  label: string;
  debit: bigint;
  credit: bigint;
}
export interface BalanceIssue {
  level: 'error' | 'warning';
  row?: number;
  message: string;
}
export interface BalanceReport {
  lines: BalanceLine[];
  issues: BalanceIssue[];
  totalDebit: bigint;
  totalCredit: bigint;
  balanced: boolean;
}

/** Lecture CSV (RFC 4180) : guillemets, guillemets doublés, sauts de ligne dans une cellule. */
export function parseCsv(text: string, separator?: ';' | ',' | '\t'): string[][] {
  const src = text.replace(/^\ufeff/, '');
  const first = src.split(/\r?\n/, 1)[0] ?? '';
  const count = (c: string) => first.split(c).length;
  const sep =
    separator ?? ([';', '\t', ','] as const).reduce((a, b) => (count(b) > count(a) ? b : a));
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Propose une correspondance d'après les en-têtes ; null si l'utilisateur doit choisir. */
export function guessMapping(header: string[]): ColumnMapping | null {
  const h = header.map(plain);
  const find = (re: RegExp) => h.findIndex((x) => re.test(x));
  const account = find(/^(n°? ?|numero |no )?(de )?compte|^account/);
  const label = find(/intitule|libelle|designation|label/);
  const debit = find(/debit/);
  const credit = find(/credit/);
  const signed = find(/^solde$|solde signe|^balance$/);
  if (account < 0 || label < 0) return null;
  if (debit >= 0 && credit >= 0) return { account, label, debit, credit };
  return signed >= 0 ? { account, label, signed } : null;
}

export function readBalance(
  rows: unknown[][],
  mapping: ColumnMapping,
  opts: { hasHeader?: boolean; knownAccounts?: string[] } = {},
): BalanceReport {
  const start = opts.hasHeader === false ? 0 : 1;
  const issues: BalanceIssue[] = [];
  const lines: BalanceLine[] = [];
  const seen = new Map<string, number>();
  const known = opts.knownAccounts ? new Set(opts.knownAccounts) : null;
  const knownPrefix = (a: string) => {
    for (let n = a.length; n >= 2; n--) if (known!.has(a.slice(0, n))) return true;
    return false;
  };
  for (let i = start; i < rows.length; i++) {
    const row = rows[i] ?? [];
    const n = i + 1;
    const account = String(row[mapping.account] ?? '').replace(/\s/g, '');
    const label = String(row[mapping.label] ?? '').trim();
    if (!account && /^total/i.test(label)) continue;
    if (/^total/i.test(account)) continue;
    if (!/^[1-9]\d{1,11}$/.test(account)) {
      issues.push({
        level: 'error',
        row: n,
        message: `Numéro de compte invalide : « ${account} »`,
      });
      continue;
    }
    let debit: bigint | null;
    let credit: bigint | null;
    if (mapping.signed !== undefined) {
      const s = parseAmount(row[mapping.signed]);
      debit = s === null ? null : s > 0n ? s : 0n;
      credit = s === null ? null : s < 0n ? -s : 0n;
    } else {
      debit = parseAmount(row[mapping.debit ?? -1]);
      credit = parseAmount(row[mapping.credit ?? -1]);
    }
    if (debit === null || credit === null) {
      issues.push({
        level: 'error',
        row: n,
        message: `Montant non numérique ou non entier (compte ${account})`,
      });
      continue;
    }
    const previousRow = seen.get(account);
    if (previousRow) {
      issues.push({
        level: 'error',
        row: n,
        message: `Compte ${account} déjà présent à la ligne ${previousRow}`,
      });
      continue;
    }
    seen.set(account, n);
    if (known && !knownPrefix(account))
      issues.push({
        level: 'warning',
        row: n,
        message: `Compte ${account} inconnu du plan SYSCOHADA`,
      });
    lines.push({ account, label, debit, credit });
  }
  const totalDebit = lines.reduce((s, l) => s + l.debit, 0n);
  const totalCredit = lines.reduce((s, l) => s + l.credit, 0n);
  if (!lines.length) issues.push({ level: 'error', message: 'Aucune ligne de compte trouvée' });
  if (totalDebit !== totalCredit)
    issues.push({
      level: 'error',
      message: `Balance déséquilibrée : débit ${totalDebit}, crédit ${totalCredit}, écart ${totalDebit - totalCredit}`,
    });
  return { lines, issues, totalDebit, totalCredit, balanced: totalDebit === totalCredit };
}
