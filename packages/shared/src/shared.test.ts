import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  addMonths,
  CycleMapper,
  can,
  canInMission,
  computeLeadLine,
  createMissionSchema,
  expandPrefixes,
  formatAmount,
  formatPercent,
  guessMapping,
  mergeBalances,
  parseAmount,
  periodPrice,
  parseCsv,
  readBalance,
  subscriptionState,
  totalOf,
  visaCircuit,
} from './index';

const root = path.resolve(__dirname, '../../..');
const load = (f: string) => parseCsv(readFileSync(path.join(root, 'data', f), 'utf8'));
const cycles = JSON.parse(
  readFileSync(path.join(root, 'data/referentiel/cycles.json'), 'utf8'),
) as {
  code: string;
  prefixes: string[];
}[];
const rules = cycles.flatMap((c) => expandPrefixes(c.code, c.prefixes));
const read = (f: string) => {
  const rows = load(f);
  return readBalance(rows, guessMapping(rows[0]!)!);
};

describe('montants', () => {
  it('lit les écritures courantes et refuse les décimales', () => {
    expect(parseAmount('1 234 567')).toBe(1234567n);
    expect(parseAmount('1.234.567')).toBe(1234567n);
    expect(parseAmount('1,234,567.00')).toBe(1234567n);
    expect(parseAmount('(500)')).toBe(-500n);
    expect(parseAmount('')).toBe(0n);
    expect(parseAmount('12,5')).toBeNull();
    expect(parseAmount(12.5)).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });
  it('affiche les milliers et les pourcentages', () => {
    expect(formatAmount(-1234567n)).toBe('-1\u00a0234\u00a0567');
    expect(formatPercent(-1250n)).toBe('-12,50\u00a0%');
    expect(formatPercent(null)).toBe('n.s.');
  });
});

describe('plan comptable', () => {
  const accounts = JSON.parse(
    readFileSync(path.join(root, 'data/referentiel/plan-comptable.json'), 'utf8'),
  ) as { number: string; label: string; normalSide: string }[];
  const numbers = new Set(accounts.map((a) => a.number));
  it('ne contient ni doublon, ni compte sans son compte parent', () => {
    expect(numbers.size).toBe(accounts.length);
    expect(accounts.filter((a) => !/^[1-8]\d{1,3}$/.test(a.number) || !a.label.trim())).toEqual([]);
    expect([...numbers].filter((n) => n.length > 2 && !numbers.has(n.slice(0, -1)))).toEqual([]);
    expect(accounts.every((a) => a.normalSide === 'D' || a.normalSide === 'C')).toBe(true);
  });
  it('suit le plan révisé : 20 supprimé, 104 compte de l’exploitant, 105 primes', () => {
    expect(numbers.has('20')).toBe(false);
    expect(accounts.find((a) => a.number === '104')?.label).toBe("Compte de l'exploitant");
    expect(accounts.find((a) => a.number === '105')?.label).toBe('Primes liées au capital social');
  });
  it('rattache chaque compte à un cycle', () => {
    expect([...numbers].filter((n) => !rules.some((r) => n.startsWith(r.prefix)))).toEqual([]);
  });
});

describe('cycles', () => {
  it('applique le préfixe le plus long, puis la règle du cabinet', () => {
    const m = new CycleMapper([
      { prefix: '8', cycleCode: 'A11' },
      { prefix: '89', cycleCode: 'A9' },
      { prefix: '89', cycleCode: 'A2', custom: true },
    ]);
    expect(m.map('811000')).toBe('A11');
    expect(m.map('891000')).toBe('A2');
    expect(m.map('999')).toBeNull();
  });
  it('rattache tous les comptes de la balance de test', () => {
    const m = new CycleMapper(rules);
    const lines = read('balance_N.csv').lines;
    expect(lines.filter((l) => !m.map(l.account))).toEqual([]);
    const expected: Record<string, string> = {
      '101000': 'A2',
      '162000': 'A3',
      '283100': 'A4',
      '311000': 'A5',
      '601100': 'A6',
      '411100': 'A7',
      '661100': 'A8',
      '891000': 'A9',
      '521100': 'A10',
      '622200': 'A11',
    };
    for (const [account, cycle] of Object.entries(expected)) expect(m.map(account)).toBe(cycle);
  });
});

describe('balances', () => {
  it('lit les deux balances de test, équilibrées', () => {
    for (const f of ['balance_N.csv', 'balance_N-1.csv']) {
      const r = read(f);
      expect(r.issues).toEqual([]);
      expect(r.lines).toHaveLength(35);
      expect(r.balanced).toBe(true);
    }
  });
  it('signale déséquilibre, doublon, montant et compte faux', () => {
    const rows = parseCsv(
      'Compte,Libellé,Débit,Crédit\n401,F,0,100\n401,F,0,1\n411,C,abc,0\nX1,?,1,0\n521,B,50,0',
    );
    const r = readBalance(rows, guessMapping(rows[0]!)!);
    expect(r.balanced).toBe(false);
    expect(r.issues).toHaveLength(4);
  });
  it('accepte un solde signé et les guillemets', () => {
    const rows = parseCsv(
      'Compte;Intitulé;Solde\n521;"Banque; ""CBAO""";100\n401;Fournisseurs;-100',
    );
    const r = readBalance(rows, guessMapping(rows[0]!)!);
    expect(r.lines[0]).toEqual({
      account: '521',
      label: 'Banque; "CBAO"',
      debit: 100n,
      credit: 0n,
    });
    expect(r.balanced).toBe(true);
  });
});

describe('feuilles maîtresses', () => {
  const t = { amount: 1000n, basisPoints: 1000n };
  const line = (current: bigint, previous: bigint) =>
    computeLeadLine({ account: '1', label: '', current, previous }, t);
  it('calcule écart, pourcentage et caractère significatif', () => {
    expect(line(12000n, 10000n)).toMatchObject({
      variation: 2000n,
      variationBp: 2000n,
      significant: true,
    });
    expect(line(100500n, 99000n)).toMatchObject({ variationBp: 152n, significant: false });
    expect(line(5000n, 0n)).toMatchObject({ variationBp: null, significant: true });
    expect(line(-12000n, -10000n)).toMatchObject({ variation: -2000n, variationBp: -2000n });
  });
  it('boucle avec la balance : le total des soldes signés est nul', () => {
    const signed = (f: string) => read(f).lines.map((l) => ({ ...l, balance: l.debit - l.credit }));
    const total = totalOf(mergeBalances(signed('balance_N.csv'), signed('balance_N-1.csv')));
    expect(total.current).toBe(0n);
    expect(total.previous).toBe(0n);
  });
});

describe('droits et validations', () => {
  it("l'administrateur du cabinet ne voit pas les missions", () => {
    expect(can('ADMIN_CABINET', 'users.manage')).toBe(true);
    expect(can('ADMIN_CABINET', 'missions.readAll')).toBe(false);
    expect(canInMission('EQCR', 'worksheet.write')).toBe(false);
  });
  it('construit le circuit de visas', () => {
    expect(visaCircuit({ visaLevels: 2, eqcrRequired: false })).toEqual([
      'AUDITEUR',
      'CHEF_MISSION',
    ]);
    expect(visaCircuit({ visaLevels: 3, eqcrRequired: true })).toEqual([
      'AUDITEUR',
      'CHEF_MISSION',
      'EQCR',
      'ASSOCIE',
    ]);
  });
  it('refuse des seuils incohérents', () => {
    const base = {
      mandateId: '0b9f5a52-6c0e-4b43-9b7c-0c1c5a3f7e11',
      fiscalYear: 2026,
      startsOn: '2026-01-01',
      endsOn: '2026-12-31',
      materiality: '100',
      planningMateriality: '80',
      trivialThreshold: '5',
      variationPercent: 10,
      visaLevels: 3,
      eqcrRequired: false,
    };
    expect(createMissionSchema.safeParse(base).success).toBe(true);
    expect(createMissionSchema.safeParse({ ...base, planningMateriality: '200' }).success).toBe(
      false,
    );
    expect(createMissionSchema.safeParse({ ...base, materiality: '1.5' }).success).toBe(false);
  });
});

describe('abonnement', () => {
  const at = (s: string) => new Date(s).getTime();
  const c = { planId: 'CABINET', trialEndsAt: '2027-01-31T00:00:00Z', paidUntil: null };
  it.each([
    ['2027-01-20T00:00:00Z', 'ESSAI'],
    ['2027-02-10T00:00:00Z', 'RETARD'],
    ['2027-02-16T00:00:00Z', 'LECTURE_SEULE'],
  ])('%s : %s', (now, state) => expect(subscriptionState(c, at(now)).state).toBe(state));
  it('sans formule, aucune échéance', () => {
    expect(subscriptionState({ ...c, planId: null }, at('2030-01-01')).state).toBe('LIBRE');
  });
  it('payé : la plus lointaine des deux dates compte', () => {
    const paid = { ...c, paidUntil: '2027-03-01T00:00:00Z' };
    expect(subscriptionState(paid, at('2027-02-16T00:00:00Z')).state).toBe('ACTIF');
  });
  it('un mois après le 31 janvier reste en février', () => {
    expect(addMonths(new Date('2027-01-31T10:00:00Z'), 1).toISOString()).toBe(
      '2027-02-28T10:00:00.000Z',
    );
    expect(addMonths(new Date('2027-12-15T00:00:00Z'), 12).toISOString().slice(0, 10)).toBe(
      '2028-12-15',
    );
  });
  it("le prix annuel vaut douze mois s'il n'est pas fixé", () => {
    expect(periodPrice({ monthlyPrice: 10n, yearlyPrice: null }, 12)).toBe(120n);
    expect(periodPrice({ monthlyPrice: null, yearlyPrice: null }, 12)).toBeNull();
  });
});
