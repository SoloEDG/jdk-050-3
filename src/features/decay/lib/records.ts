import type { ArcFit, DecayEndpointRecord, DecayEvent, MassCandidate, MissingSolution, Point, TrackId, VertexFit } from '../../../shared/types';

const round = (value: number, digits = 3) => +value.toFixed(digits);
const roundPoint = (point: Point) => ({ x: round(point.x, 2), y: round(point.y, 2) });

export function endpointRecord(event: DecayEvent, fits: ArcFit[], vertex: VertexFit,
  missing: MissingSolution, candidate: MassCandidate, strength: number, signature: string,
  created: string): DecayEndpointRecord {
  const candidateMass = candidate.mass;
  return {
    version: 1,
    id: `rec-${event.seed}-${event.scenario}-${Math.round(candidateMass)}-${Math.round(strength * 100)}`,
    created, scenario: event.scenario, familyId: event.familyId, seed: event.seed, strength,
    motherMass: event.motherMass, vertex: roundPoint(vertex.vertex), candidateMass,
    signature: `${signature}#m=${Math.round(candidateMass)}`,
    tracks: fits.map(fit => ({
      trackId: fit.trackId as TrackId, symbol: fit.symbol, mass: fit.mass, charge: fit.charge,
      curvature: round(fit.curvature, 6), momentum: round(fit.momentum, 3),
      momentumSigma: round(fit.momentumSigma, 3), direction: round(fit.direction, 4),
      sigma: round(fit.sigma, 3), start: roundPoint(fit.start), end: roundPoint(fit.end),
    })),
    invisible: {
      mass: candidateMass, direction: round(missing.direction, 4),
      momentum: round(candidate.momentum, 3), energy: round(candidate.energy, 3),
    },
    chi2: round(vertex.chi2, 2),
  };
}
