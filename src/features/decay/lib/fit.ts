import { clamp } from '../../../shared/geometry';
import type { ArcFit, Charge, DecaySample, DecayTrack, Point } from '../../../shared/types';
import { CURVATURE_SCALE } from '../model/synthesis';

export interface Circle { cx: number; cy: number; radius: number; turn: 1 | -1 }

/** Kåsa weighted algebraic circle fit; returns null if the normal equations are singular. */
export function circleFit(samples: DecaySample[]): Circle | null {
  if (samples.length < 3) return null;
  /* Centre the data first: raw coordinates ~10³ make the Kåsa normal equations badly conditioned. */
  const ox = samples.reduce((sum, s) => sum + s.x, 0) / samples.length;
  const oy = samples.reduce((sum, s) => sum + s.y, 0) / samples.length;
  const m = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  for (const sample of samples) {
    /* Locked samples are calibration anchors: they dominate the algebraic fit. */
    const w = (sample.locked ? 14 : 1) / (sample.sigma * sample.sigma);
    const x = sample.x - ox, y = sample.y - oy;
    const q = x * x + y * y;
    m[0][0] += w * x * x; m[0][1] += w * x * y; m[0][2] += w * x; m[0][3] -= w * x * q;
    m[1][0] += w * x * y; m[1][1] += w * y * y; m[1][2] += w * y; m[1][3] -= w * y * q;
    m[2][0] += w * x; m[2][1] += w * y; m[2][2] += w; m[2][3] -= w * q;
  }
  /* Scale so that the largest entry is ~1 before elimination. */
  const scale = Math.max(1e-12, Math.max(...m.map(row => Math.max(...row.map(Math.abs)))));
  for (const row of m) for (let j = 0; j < 4; j++) row[j] /= scale;
  for (let col = 0; col < 3; col++) {
    let best = col;
    for (let row = col + 1; row < 3; row++) if (Math.abs(m[row][col]) > Math.abs(m[best][col])) best = row;
    if (Math.abs(m[best][col]) < 1e-12) return null;
    [m[col], m[best]] = [m[best], m[col]];
    const pivot = m[col][col];
    for (let j = col; j < 4; j++) m[col][j] /= pivot;
    for (let row = 0; row < 3; row++) {
      if (row === col) continue;
      const factor = m[row][col];
      for (let j = col; j < 4; j++) m[row][j] -= factor * m[col][j];
    }
  }
  const cx = -m[0][3] / 2 + ox, cy = -m[1][3] / 2 + oy;
  const radius = Math.sqrt(Math.max(.5, (cx - ox) * (cx - ox) + (cy - oy) * (cy - oy) - m[2][3]));
  let turn = 0;
  for (let i = 0; i + 2 < samples.length; i++) {
    const a = samples[i], b = samples[i + 1], c = samples[i + 2];
    turn += (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  }
  return { cx, cy, radius, turn: turn >= 0 ? 1 : -1 };
}

/**
 * Heading at the junction: for the mother, the direction it was travelling before stopping; for a
 * daughter, the direction it leaves. Averaged over the last few samples to damp noise.
 */
export function junctionHeading(circle: Circle, samples: DecaySample[], mother: boolean): number {
  const terminal = mother ? samples[samples.length - 1] : samples[0];
  const inner = mother ? samples[Math.max(0, samples.length - 4)] : samples[Math.min(3, samples.length - 1)];
  const radial = { x: terminal.x - circle.cx, y: terminal.y - circle.cy };
  const chord = mother ? { x: terminal.x - inner.x, y: terminal.y - inner.y } : { x: inner.x - terminal.x, y: inner.y - terminal.y };
  let tangent = { x: -radial.y, y: radial.x };
  if (tangent.x * chord.x + tangent.y * chord.y < 0) tangent = { x: -tangent.x, y: -tangent.y };
  /* Blend the chord and the tangent to reduce sensitivity to a single noisy point. */
  const chordAngle = Math.atan2(chord.y, chord.x);
  const tangentAngle = Math.atan2(tangent.y, tangent.x);
  const blend = Math.atan2(Math.sin(tangentAngle) + .45 * Math.sin(chordAngle), Math.cos(tangentAngle) + .45 * Math.cos(chordAngle));
  return blend;
}

/** Re-anchor the trajectory at its terminal and return the fitted mean curvature in chamber units. */
export function fitArc(track: DecayTrack, sigmaFloor: number, strength: number): ArcFit | null {
  const circle = circleFit(track.samples);
  if (!circle) return null;
  /* A locked sample nearest the junction pins the join; further-out locks only stiffen the arc. */
  const lockedIndices = track.samples.map((sample, index) => sample.locked ? index : -1).filter(index => index >= 0);
  const junctionIndex = track.role === 'mother' ? track.samples.length - 1 : 0;
  const anchorIndex = lockedIndices.length
    ? lockedIndices.reduce((best, index) => Math.abs(index - junctionIndex) < Math.abs(best - junctionIndex) ? index : best, lockedIndices[0])
    : -1;
  const anchorSample = anchorIndex >= 0 ? track.samples[anchorIndex] : null;
  const terminal = anchorSample ?? (track.role === 'mother' ? track.samples[track.samples.length - 1] : track.samples[0]);
  const heading = junctionHeading(circle, track.samples, track.role === 'mother');
  const signed = circle.turn / circle.radius;
  const momentum = 1.79 * CURVATURE_SCALE * Math.abs(strength || 1) / Math.max(1e-4, Math.abs(signed));
  const neutral = track.role === 'mother' && track.charge === 0;
  const charge: Charge = neutral ? 'unclear' : Math.abs(signed) < 2e-4 && track.charge !== 0 ? 'unclear'
    : circle.turn > 0 ? 'negative' : 'positive';
  let residual = 0;
  for (const sample of track.samples) {
    const d = Math.hypot(sample.x - circle.cx, sample.y - circle.cy) - circle.radius;
    residual += d * d;
  }
  const arc = track.samples.map(({ x, y }) => ({ x, y }));
  const locked = track.samples.filter(sample => sample.locked).length;
  return {
    trackId: track.id, role: track.role, label: track.label, symbol: track.symbol, mass: track.mass,
    charge, chargeSign: circle.turn > 0 ? -1 : 1, neutral,
    center: { x: circle.cx, y: circle.cy }, radius: circle.radius, curvature: signed,
    momentum, momentumSigma: Math.max(.01, momentum * (.012 + residual / Math.max(20, circle.radius * 30))),
    direction: heading, terminal, start: arc[0], end: arc[arc.length - 1],
    sigma: Math.max(sigmaFloor, Math.sqrt(residual / Math.max(1, track.samples.length - 3))),
    locked, count: track.samples.length, residual: Math.sqrt(residual / Math.max(1, track.samples.length)), arc,
  };
}

export function fitTracks(tracks: DecayTrack[], options: { strength: number; errors: Record<'mother' | 'a' | 'b', number> }): ArcFit[] {
  return tracks.map(track => fitArc(track, options.errors[track.id], options.strength))
    .filter((fit): fit is ArcFit => fit !== null);
}

export const tangentPoint = (fit: ArcFit, distance: number): Point => ({
  x: fit.terminal.x + Math.cos(fit.direction) * distance,
  y: fit.terminal.y + Math.sin(fit.direction) * distance,
});

export const angleTo = (fit: ArcFit, point: Point): number => Math.atan2(point.y - fit.terminal.y, point.x - fit.terminal.x);

export const clampDirection = (value: number): number => clamp(value, -Math.PI, Math.PI);
