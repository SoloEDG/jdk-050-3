import { clamp, DURATION, HEIGHT, seeded, WIDTH } from '../../../shared/geometry';
import type { DecayEvent, DecayTrack, Point, ScenarioKind } from '../../../shared/types';
import { carrierCeiling, familyOf, type Family } from './families';

/** Curvature → momentum conversion shared by the display and the fitter. */
export const CURVATURE_SCALE = 0.0075;
/** MeV rest mass → chamber energy units (1 a.u. ≈ 200 MeV). */
export const MASS_SCALE = 1 / 250;

export interface SynthesisConfig {
  familyId: string; scenario: ScenarioKind; seed: number;
  vertexX: number; vertexY: number; heading: number; energy: number;
  samples: number; scatter: number; blur: number; offset: number; exposure: number;
  carrierMass: number;
}

export const initialSynthesis: SynthesisConfig = {
  familyId: 'charm', scenario: 'shared', seed: 41,
  vertexX: 396, vertexY: 332, heading: 0.2, energy: 1.2,
  samples: 36, scatter: 0.4, blur: 0.4, offset: 13, exposure: 3.4,
  carrierMass: 105.7,
};

export const clampSynthesis = (config: SynthesisConfig): SynthesisConfig => ({
  ...config,
  vertexX: clamp(config.vertexX, WIDTH * .2, WIDTH * .8),
  vertexY: clamp(config.vertexY, 140, 540),
  heading: clamp(config.heading, -.85, .85),
  energy: clamp(config.energy, .5, 2.2),
  samples: Math.round(clamp(config.samples, 16, 60)),
  scatter: clamp(config.scatter, .15, 1.4),
  blur: clamp(config.blur, .15, 1.8),
  offset: clamp(config.offset, 0, 28),
  exposure: clamp(config.exposure, 1.2, 6),
  carrierMass: clamp(config.carrierMass, 0, carrierCeiling(familyOf(config.familyId))),
});

/** Point at arc length `distance` from `origin`, heading `angle`, signed curvature `curvature`. */
export function ride(origin: Point, angle: number, curvature: number, distance: number): Point {
  if (Math.abs(curvature) < 1e-6) return { x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance };
  const radius = 1 / curvature;
  return {
    x: origin.x + radius * (Math.sin(angle + curvature * distance) - Math.sin(angle)),
    y: origin.y - radius * (Math.cos(angle + curvature * distance) - Math.cos(angle)),
  };
}

export function curvatureFor(charge: number, momentum: number, strength: number): number {
  return -charge * strength * 1.79 * CURVATURE_SCALE / Math.max(.2, momentum);
}

/** Relativistic energy in chamber units. */
export const relativistic = (momentum: number, mass: number): number =>
  Math.sqrt(momentum * momentum + (mass * MASS_SCALE) ** 2);

interface Plan {
  pA: number; pB: number; angleA: number; angleB: number;
  heading: number; mother: number; carrier: number; carrierAngle: number; carrierMass: number;
}

/**
 * Build the decay in the mother rest frame, where momentum closes by construction (p_C = −p_A − p_B),
 * then boost along the mother heading. This guarantees energy and momentum conservation for any
 * carrier mass, instead of trying to force a triangle in the lab.
 */
function planKinematics(config: SynthesisConfig, family: Family, random: () => number): Plan {
  const mA = family.visible[0].mass * MASS_SCALE;
  const mB = family.visible[1].mass * MASS_SCALE;
  const mM = family.mother.mass * MASS_SCALE;
  const mC = Math.max(0, config.carrierMass) * MASS_SCALE;
  const heading = config.heading;
  const side = random() < .5 ? 1 : -1;
  const spread = .7 + random() * .55;           /* rest-frame opening between daughters */
  const ratio = .8 + random() * .4;             /* relative magnitude of the two daughters */
  const dirA = side * spread / 2, dirB = -side * spread / 2;

  /* Solve for the scale λ of daughter momenta so rest energies sum to the mother mass. */
  const rest = (lambda: number) => {
    const a = lambda * Math.cos(dirA), ay = lambda * Math.sin(dirA);
    const bx = lambda * ratio * Math.cos(dirB), by = lambda * ratio * Math.sin(dirB);
    const cx = -(a + bx), cy = -(ay + by);
    return Math.sqrt(a * a + ay * ay + mA * mA) + Math.sqrt(bx * bx + by * by + mB * mB)
      + Math.sqrt(cx * cx + cy * cy + mC * mC) - mM;
  };
  let lo = 0, hi = .2;
  for (let i = 0; i < 40 && rest(hi) < 0; i++) hi *= 1.8;
  for (let step = 0; step < 54; step++) {
    const mid = (lo + hi) / 2;
    if (rest(mid) < 0) lo = mid; else hi = mid;
  }
  const lambda = (lo + hi) / 2;
  const ax0 = lambda * Math.cos(dirA), ay0 = lambda * Math.sin(dirA);
  const bx0 = lambda * ratio * Math.cos(dirB), by0 = lambda * ratio * Math.sin(dirB);
  const cx0 = -(ax0 + bx0), cy0 = -(ay0 + by0);
  const eM = mM;
  const beta = clamp(.34 + .04 * config.energy, .25, .5);
  const gamma = 1 / Math.sqrt(1 - beta * beta);
  /* Boost along heading: parallel components get γ(· + βE), transverse unchanged. */
  /* Rotate to the boost frame, boost along +x, then rotate back to lab coordinates. */
  const rotate = (x: number, y: number, angle: number) => ({
    x: x * Math.cos(angle) - y * Math.sin(angle),
    y: x * Math.sin(angle) + y * Math.cos(angle),
  });
  const lab = (x: number, y: number, m: number) => {
    /* Express the rest-frame vector in the boost frame, boost along +x, rotate back into the lab. */
    const e = Math.sqrt(x * x + y * y + m * m);
    const r = rotate(x, y, -heading);
    const boosted = { x: gamma * (r.x + beta * e), y: r.y };
    return rotate(boosted.x, boosted.y, heading);
  };
  const A = lab(ax0, ay0, mA), B = lab(bx0, by0, mB), C = lab(cx0, cy0, mC);
  const mother = gamma * beta * eM;
  return {
    pA: Math.hypot(A.x, A.y), pB: Math.hypot(B.x, B.y), angleA: Math.atan2(A.y, A.x), angleB: Math.atan2(B.y, B.x),
    heading, mother, carrier: Math.hypot(C.x, C.y), carrierAngle: Math.atan2(C.y, C.x), carrierMass: config.carrierMass,
  };
}

function paint(track: DecayTrack, path: Point[], start: number, config: SynthesisConfig, random: () => number) {
  track.samples = path.map((point, index) => ({
    x: clamp(point.x + (random() - .5) * config.scatter, 10, WIDTH - 10),
    y: clamp(point.y + (random() - .5) * config.scatter, 10, HEIGHT - 10),
    time: start + index * .042,
    sigma: clamp(.35 + random() * config.blur, .2, 3),
    locked: false,
    segment: index < path.length * .34 ? 'head' as const : index < path.length * .67 ? 'middle' as const : 'tail' as const,
  }));
}

export function synthesise(input: SynthesisConfig, strength: number): DecayEvent {
  const config = clampSynthesis(input);
  const random = seeded(config.seed ^ 0x5eed1e);
  const family = familyOf(config.familyId);
  const plan = planKinematics(config, family, random);
  const tracks: DecayTrack[] = [
    { id: 'mother', role: 'mother', label: '母轨', symbol: family.mother.symbol, mass: family.mother.mass, charge: family.mother.charge, samples: [] },
    { id: 'a', role: 'visible', label: '支路 A', symbol: family.visible[0].symbol, mass: family.visible[0].mass, charge: family.visible[0].charge, samples: [] },
    { id: 'b', role: 'visible', label: '支路 B', symbol: family.visible[1].symbol, mass: family.visible[1].mass, charge: family.visible[1].charge, samples: [] },
  ];
  const vertex: Point = { x: config.vertexX, y: config.vertexY };
  const speed = 148 + 30 * Math.sqrt(config.energy);
  const travel = speed * config.exposure * .5;
  const start = Math.max(.12, DURATION - config.exposure - .5);

  /* Mother is traced backwards from the vertex, so its last sample is the decay point. */
  /* The neutral mother leaves no visible charge deflection in this display; a tiny offset keeps arcs tidy. */
  const motherCurvature = -curvatureFor(family.mother.charge, plan.mother, strength);
  const motherPath = Array.from({ length: config.samples }, (_, i) => {
    const distance = travel * .62 * (1 - i / Math.max(1, config.samples - 1));
    return ride(vertex, plan.heading + Math.PI, motherCurvature, distance);
  });
  paint(tracks[0], motherPath, start, config, random);

  const shift = config.scenario === 'shared' ? 0 : config.offset;
  const normal = { x: -Math.sin(plan.heading), y: Math.cos(plan.heading) };
  const originA = { x: vertex.x + normal.x * shift * .9, y: vertex.y + normal.y * shift };
  const originB = { x: vertex.x - normal.x * shift, y: vertex.y - normal.y * shift * .7 };
  paint(tracks[1], Array.from({ length: config.samples }, (_, i) =>
    ride(originA, plan.angleA, curvatureFor(family.visible[0].charge, plan.pA, strength), travel * .6 * i / Math.max(1, config.samples - 1))), start + .3, config, random);
  paint(tracks[2], Array.from({ length: config.samples }, (_, i) =>
    ride(originB, plan.angleB, curvatureFor(family.visible[1].charge, plan.pB, strength), travel * .56 * i / Math.max(1, config.samples - 1))), start + .34, config, random);

  return {
    id: `decay-${config.seed}-${config.scenario}-${Math.round(config.carrierMass)}`, seed: config.seed,
    scenario: config.scenario, familyId: config.familyId, motherMass: family.mother.mass, truthVertex: vertex,
    origin: { x: motherPath[0].x, y: motherPath[0].y }, heading: plan.heading, tracks,
    timeWindow: [start, tracks[0].samples[config.samples - 1].time], carrierMass: config.carrierMass,
    decayTime: tracks[0].samples[config.samples - 1].time,
    truth: { mother: plan.mother, a: plan.pA, b: plan.pB, carrier: plan.carrier, carrierAngle: plan.carrierAngle, angleA: plan.angleA, angleB: plan.angleB },
  };
}
