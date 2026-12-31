import type { CycleRule } from './cycles';

/** Développe « 14 à 19 » en règles de préfixes. Utilisé par le seed du référentiel et ses tests, jamais par les écrans. */
export function expandPrefixes(cycleCode: string, prefixes: string[]): CycleRule[] {
  return prefixes.flatMap((p) => {
    const range = /^(\d+)-(\d+)$/.exec(p);
    if (!range) return [{ prefix: p, cycleCode }];
    const [from, to] = [Number(range[1]), Number(range[2])];
    return Array.from({ length: to - from + 1 }, (_, i) => ({
      prefix: String(from + i),
      cycleCode,
    }));
  });
}
