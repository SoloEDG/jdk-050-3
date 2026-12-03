import type { DecayEndpointRecord, DecaySolution } from '../../../shared/types';

export interface Archive {
  records: DecayEndpointRecord[];
  multiple: boolean;
}

/** Endpoint archive: only shared-vertex decays with closed kinematics contribute records. */
export function buildArchive(solutions: DecaySolution[]): Archive {
  const seen = new Set<string>();
  const records: DecayEndpointRecord[] = [];
  for (const solution of solutions) {
    for (const record of solution.records) {
      const key = `${record.signature}#${Math.round(record.candidateMass)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      records.push(record);
    }
  }
  return { records, multiple: solutions.some(s => s.verdict === 'decay' && s.masses.multiple) };
}
