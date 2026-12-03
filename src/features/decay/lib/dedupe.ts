import type { DecayEndpointRecord, DecaySolution } from '../../../shared/types';

/** Order-independent fingerprint of a solution: swapping branch A/B yields the same key. */
export function solutionKey(solution: DecaySolution): string {
  const branches = solution.visible.map(fit => [
    fit.mass.toFixed(1), Math.abs(fit.chargeSign), fit.momentum.toFixed(1), Math.abs(fit.curvature).toFixed(4),
  ].join(':')).sort();
  return [solution.familyId, solution.motherMass.toFixed(1), solution.verdict, solution.masses.nominal ?? -1, ...branches].join('|');
}

export interface MergedSolutions {
  solutions: DecaySolution[];
  swapMerged: number;
}

/**
 * Collapse equivalent swap solutions so the same physical decay is booked once. A swapped pair is
 * detected by the canonical key (branch identity removed); the first one keeps its archive records.
 */
export function mergeSwaps(solutions: DecaySolution[]): MergedSolutions {
  const kept = new Map<string, DecaySolution>();
  const output: DecaySolution[] = [];
  let swapMerged = 0;
  for (const solution of solutions) {
    const key = solutionKey(solution);
    const previous = kept.get(key);
    if (previous) {
      swapMerged++;
      output.push({ ...solution, swapMerged: 1, records: [] });
      continue;
    }
    kept.set(key, solution);
    output.push(solution);
  }
  return { solutions: output, swapMerged };
}

/** Archive of endpoint records, one per distinct signature + candidate mass. */
export function mergeRecords(records: DecayEndpointRecord[]): DecayEndpointRecord[] {
  const seen = new Set<string>();
  const output: DecayEndpointRecord[] = [];
  for (const record of records) {
    const key = `${record.signature}#${Math.round(record.candidateMass)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(record);
  }
  return output;
}
