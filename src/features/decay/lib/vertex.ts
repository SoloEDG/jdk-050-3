import type { ArcFit, Point, TrackId, VertexFit, VertexLine } from '../../../shared/types';

/** Two straight lines anchored at each fit's terminal; the crossing is a candidate vertex. */
function crossing(a: ArcFit, b: ArcFit): Point | null {
  const da = { x: Math.cos(a.direction), y: Math.sin(a.direction) };
  const db = { x: Math.cos(b.direction), y: Math.sin(b.direction) };
  const det = da.x * db.y - da.y * db.x;
  if (Math.abs(det) < 1e-3) return null;
  const rx = b.terminal.x - a.terminal.x, ry = b.terminal.y - a.terminal.y;
  const t = (rx * db.y - ry * db.x) / det;
  return { x: a.terminal.x + da.x * t, y: a.terminal.y + da.y * t };
}

function weighted(fits: ArcFit[], anchors: Point[]): { vertex: Point; chi2: number; lines: VertexLine[] } {
  const weights = fits.map(fit => 1 / Math.pow(Math.max(.15, fit.sigma), 2));
  const total = weights.reduce((sum, value) => sum + value, 0);
  const vertex = anchors.map((anchor, i) => ({ x: anchor.x * weights[i], y: anchor.y * weights[i] }))
    .reduce((sum, value) => ({ x: sum.x + value.x, y: sum.y + value.y }), { x: 0, y: 0 });
  const resolved: Point = { x: vertex.x / total, y: vertex.y / total };
  const lines: VertexLine[] = [];
  let chi2 = 0;
  for (let i = 0; i < fits.length; i++) {
    const fit = fits[i];
    const sigma = Math.max(.15, fit.sigma);
    const lateral = Math.abs((anchors[i].x - resolved.x) * Math.sin(fit.direction) - (anchors[i].y - resolved.y) * Math.cos(fit.direction));
    chi2 += Math.pow(lateral / sigma, 2);
    lines.push({ trackId: fit.trackId, distance: lateral, sigma, weight: weights[i] });
  }
  return { vertex: resolved, chi2, lines };
}

/** Vertex for daughters: their rays should share one origin. */
export function daughterVertex(fits: ArcFit[]): VertexFit {
  const visible = fits.filter(fit => fit.role === 'visible');
  const dof = Math.max(1, visible.length - 1);
  if (visible.length < 2) return { vertex: { x: 0, y: 0 }, chi2: 999, dof, pull: 99, spread: 99, lines: [], pass: false };
  /* Daughters must leave from one point; the mother terminal is checked separately. */
  const anchors = visible.map(fit => fit.terminal);
  const solved = weighted(visible, anchors);
  /* The crossing must agree with the weighted midpoint; if it does not, the rays are only nearly
     parallel and the crossing is numerically unstable — keep the midpoint. */
  const cross = crossing(visible[0], visible[1]);
  if (cross && Math.hypot(cross.x - solved.vertex.x, cross.y - solved.vertex.y) <= 1.5) {
    solved.vertex = cross;
  }
  const spread = Math.max(...visible.map(fit => Math.hypot(fit.terminal.x - solved.vertex.x, fit.terminal.y - solved.vertex.y)));
  const pull = Math.sqrt(solved.chi2 / dof);
  /* 2.6σ threshold: a genuine shared vertex stays well inside; a visual crossing does not. */
  return { vertex: solved.vertex, chi2: solved.chi2, dof, pull, spread, lines: solved.lines, pass: pull <= 2.6 };
}

/** Gap between the mother terminal and the daughter vertex, expressed in units of mother sigma. */
export function motherGap(mother: ArcFit | null, vertex: Point): { gap: number; sigma: number } {
  if (!mother) return { gap: 99, sigma: 1 };
  const gap = Math.hypot(mother.terminal.x - vertex.x, mother.terminal.y - vertex.y);
  return { gap, sigma: Math.max(.15, mother.sigma) };
}

export const trackName = (id: TrackId): string => id === 'mother' ? '母轨' : id === 'a' ? '支路 A' : '支路 B';
