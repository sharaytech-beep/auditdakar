/** Rattachement d'un compte à un cycle : le préfixe le plus long l'emporte ; à longueur égale, la règle du cabinet. */
export interface CycleRule {
  prefix: string;
  cycleCode: string;
  /** true : surcharge propre au cabinet. */
  custom?: boolean;
}

export class CycleMapper {
  private readonly rules = new Map<string, string>();
  private readonly maxLength: number;

  constructor(rules: CycleRule[]) {
    for (const r of rules.filter((x) => !x.custom)) this.rules.set(r.prefix, r.cycleCode);
    for (const r of rules.filter((x) => x.custom)) this.rules.set(r.prefix, r.cycleCode);
    this.maxLength = Math.max(0, ...rules.map((r) => r.prefix.length));
  }

  map(account: string): string | null {
    for (let n = Math.min(account.length, this.maxLength); n > 0; n--) {
      const code = this.rules.get(account.slice(0, n));
      if (code) return code;
    }
    return null;
  }
}
