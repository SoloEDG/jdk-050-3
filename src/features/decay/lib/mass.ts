import type { ArcFit, MassCandidate, MassScan, MissingSolution, Point } from '../../../shared/types';
import { massCatalogue } from '../model/families';
import { MASS_SCALE } from '../model/synthesis';

export const momentumOf = (fit: ArcFit): Point => ({
  x: Math.cos(fit.direction) * fit.momentum, y: Math.sin(fit.direction) * fit.momentum,
});

/** Energy in chamber units: E = sqrt(p² + (m·scale)²). */
export const energyOf = (mass: number, momentum: number): number =>
  Math.sqrt(momentum * momentum + (mass * MASS_SCALE) ** 2);

export const energyOfFit = (fit: ArcFit): number => energyOf(fit.mass, fit.momentum);

const EMPTY: MissingSolution = {
  px: 0, py: 0, magnitude: 0, direction: 0, energy: 0, mass2: 0, mass2Sigma: 0, mass: null,
  sigma: 1, applicable: false, pass: false,
};

export const emptyMissing = (): MissingSolution => ({ ...EMPTY });

export function momentumSigmaOf(fits: ArcFit[]): number {
  return Math.sqrt(fits.reduce((sum, fit) => sum + fit.momentumSigma ** 2, 0));
}

/**
 * Invisible carrier closes 2-D momentum. Its mass follows from m² = E² − p²; near the massless
 * corner this is ill-conditioned, so the uncertainty is propagated and reported.
 */
export function missingCarrier(mother: ArcFit, visible: ArcFit[]): MissingSolution {
  const pMother = momentumOf(mother);
  const pVisible = visible.reduce((sum, fit) => {
    const p = momentumOf(fit);
    return { x: sum.x + p.x, y: sum.y + p.y };
  }, { x: 0, y: 0 });
  const px = pMother.x - pVisible.x, py = pMother.y - pVisible.y;
  const magnitude = Math.hypot(px, py);
  const sigma = momentumSigmaOf([mother, ...visible]);
  const deficit = energyOfFit(mother) - visible.reduce((sum, fit) => sum + energyOfFit(fit), 0);
  const energySigma = sigma;
  /* σ(m²) from first-order propagation: ∂m²/∂E = 2E, ∂m²/∂p = −2p. */
  const mass2Sigma = 2 * Math.sqrt((deficit * energySigma) ** 2 + (magnitude * sigma) ** 2);
  const mass2 = deficit * deficit - magnitude * magnitude;
  const mass = mass2 > 0 ? Math.sqrt(mass2) / MASS_SCALE : null;
  return {
    px, py, magnitude, direction: Math.atan2(py, px), energy: deficit, mass2, mass2Sigma, mass,
    /* Closure residual expressed in σ, so the UI can quote a physically meaningful tolerance. */
    sigma: Math.sqrt(mass2Sigma ** 2 + sigma ** 2), applicable: true,
    /* A massless carrier can absorb any positive e−p residual; only a deficit below that fails. */
    pass: deficit - magnitude >= -2.5 * Math.max(sigma, 0.04),
  };
}

/** Ghost arc: from the vertex along missing momentum; lighter carriers travel further. */
function ghostPath(vertex: Point, direction: number, deficit: number, mass: number): Point[] {
  const momentum = Math.sqrt(Math.max(0, deficit * deficit - (mass * MASS_SCALE) ** 2));
  const length = 26 + momentum * 26;
  return Array.from({ length: 9 }, (_, i) => {
    const step = (length * i) / 8;
    return { x: vertex.x + Math.cos(direction) * step, y: vertex.y + Math.sin(direction) * step };
  });
}

/** Interval of carrier masses compatible with closure at 2σ. */
export function massInterval(missing: MissingSolution): [number, number] | null {
  if (!missing.applicable) return null;
  const hi2 = missing.mass2 + 2 * missing.mass2Sigma;
  if (hi2 <= 0) return null;
  const upper = Math.sqrt(hi2) / MASS_SCALE;
  const lower = Math.sqrt(Math.max(0, missing.mass2 - 2 * missing.mass2Sigma)) / MASS_SCALE;
  return [Math.min(lower, upper), Math.max(upper, lower + 1e-6)];
}

/** Sweep catalogue masses; allowed means inside the closure interval at 2σ. */
export function scanMasses(missing: MissingSolution, vertex: Point): MassScan {
  const interval = massInterval(missing);
  if (!interval) return { nominal: null, interval: null, candidates: [], multiple: false };
  const candidates: MassCandidate[] = massCatalogue.map(entry => {
    const momentum = Math.sqrt(Math.max(0, missing.energy ** 2 - (entry.mass * MASS_SCALE) ** 2));
    const allowed = entry.mass >= interval[0] && entry.mass <= interval[1];
    /* Margin in σ of m²: how far inside the allowed band the candidate sits. */
    const margin = (missing.mass2 - (entry.mass * MASS_SCALE) ** 2) / Math.max(1e-6, missing.mass2Sigma);
    return {
      mass: entry.mass, label: entry.label, allowed, margin,
      momentum, direction: missing.direction,
      energy: energyOf(entry.mass, missing.magnitude),
      trajectory: ghostPath(vertex, missing.direction, Math.max(0, missing.energy), entry.mass),
    };
  });
  const allowed = candidates.filter(candidate => candidate.allowed);
  /* Prefer the candidate closest to the central closure mass; fall back to the lightest allowed. */
  const central = missing.mass;
  const nominal = allowed.length
    ? (central === null ? allowed[0]
      : [...allowed].sort((a, b) => Math.abs(a.mass - central) - Math.abs(b.mass - central))[0])
    : null;
  return { nominal: nominal ? nominal.mass : null, interval, candidates, multiple: allowed.length > 1 };
}
