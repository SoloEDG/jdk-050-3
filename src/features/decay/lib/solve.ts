import type { DecayEndpointRecord, DecayEvent, DecaySolution, ReconstructionOptions, Verdict } from '../../../shared/types';
import { fitTracks } from './fit';
import { daughterVertex, motherGap } from './vertex';
import { emptyMissing, missingCarrier, scanMasses } from './mass';
import { endpointRecord } from './records';
import { mergeRecords, mergeSwaps } from './dedupe';

const round = (value: number, digits = 3) => +value.toFixed(digits);

/** Order-independent signature: swapping branch A/B must not create a second decay. */
export function canonicalSignature(event: DecayEvent, options: ReconstructionOptions): string {
  const branches = event.tracks
    .filter(track => track.role === 'visible')
    .map(track => [track.mass.toFixed(1), Math.abs(track.charge), track.samples.length].join(':'))
    .sort();
  return [event.familyId, event.motherMass.toFixed(1), round(options.strength, 2), event.tracks.length, ...branches].join('~');
}

const netCharge = (fits: DecaySolution['visible']): number => fits.reduce((sum, fit) => sum + fit.chargeSign, 0);

export interface SolveArchive {
  solutions: DecaySolution[];
  records: DecayEndpointRecord[];
  swapMerged: number;
}

/**
 * Joint reconstruction of several events: each arc is fitted alone, then each event is checked for a
 * shared vertex and closure. Swapped branches of the same event collapse into one solution.
 */
export function solveArchive(events: DecayEvent[], options: ReconstructionOptions,
  created = new Date().toISOString()): SolveArchive {
  const merged = mergeSwaps(events.map(event => solveEvent(event, options, created)));
  const records = mergeRecords(merged.solutions.flatMap(solution => solution.records));
  return { solutions: merged.solutions, records, swapMerged: merged.swapMerged };
}

export function solveEvent(event: DecayEvent, options: ReconstructionOptions, created = new Date().toISOString()): DecaySolution {
  const fits = fitTracks(event.tracks, options);
  const mother = fits.find(fit => fit.trackId === 'mother') ?? null;
  const visible = fits.filter(fit => fit.role === 'visible');
  const vertexFit = daughterVertex(visible);
  const gap = motherGap(mother, vertexFit.vertex);

  /* The junction requires daughters on one origin AND the mother stopping there. */
  const daughterSplit = !vertexFit.pass;
  const motherLead = mother ? gap.gap > Math.max(2.6, gap.sigma * 2.6) : true;
  const sharedVertex = !daughterSplit && !motherLead;

  const missing = mother && visible.length ? missingCarrier(mother, visible) : emptyMissing();
  const masses = scanMasses(missing, vertexFit.vertex);

  /* One inferred carrier can absorb at most one unit of charge. */
  const expectedCharge = mother ? mother.chargeSign : 0;
  const chargeResidual = mother ? netCharge(visible) - expectedCharge : 9;
  const chargeMismatch = Math.abs(chargeResidual) > 1;

  let verdict: Verdict;
  if (!sharedVertex) verdict = 'brush';
  else if (chargeMismatch || (missing.applicable && !missing.pass)) verdict = 'inconsistent';
  else verdict = 'decay';

  const notes: string[] = [];
  if (daughterSplit) notes.push('可见支路各自成弧，端点不共用同一顶点。');
  if (motherLead) notes.push(`母轨终点距候选顶点 ${gap.gap.toFixed(1)} mm（${(gap.gap / gap.sigma).toFixed(1)}σ），母轨并未在此消失。`);
  if (verdict === 'brush') notes.push('投影中的交叉只是擦肩，不把它当作衰变。');
  if (chargeMismatch) notes.push(`可见支路电荷和 ${netCharge(visible) >= 0 ? '+' : ''}${netCharge(visible)}，与母轨相差 ${chargeResidual >= 0 ? '+' : ''}${chargeResidual}e；单个不成像产物最多带走 ±1e。`);
  else if (sharedVertex && Math.abs(chargeResidual) > 0) notes.push(`不成像产物需带走 ${-chargeResidual >= 0 ? '+' : ''}${-chargeResidual}e 电荷。`);
  if (missing.applicable && !missing.pass) notes.push('逐条最佳拟合后叠加动量，找不到共同的守恒解。');
  if (sharedVertex && verdict === 'decay' && masses.multiple) notes.push('质量扫描仍有多个候选通过，未强行取值，保留端点记录待复核。');
  if (sharedVertex && verdict === 'decay' && masses.interval) notes.push(`候选质量区间 ${Math.round(masses.interval[0])}–${Math.round(masses.interval[1])} MeV/c²。`);

  const signature = canonicalSignature(event, options);
  const records = verdict === 'decay' && sharedVertex && missing.pass
    ? masses.candidates.filter(candidate => candidate.allowed).map(candidate =>
      endpointRecord(event, fits, vertexFit, missing, candidate, options.strength, signature, created))
    : [];

  return {
    id: `${event.id}-${round(options.strength, 2)}`, scenario: event.scenario, verdict,
    familyId: event.familyId, motherMass: event.motherMass, vertex: vertexFit, fits, mother, visible,
    missing, masses, chargeResidual, notes, signature, canonical: signature, swapMerged: 0, records,
  };
}
