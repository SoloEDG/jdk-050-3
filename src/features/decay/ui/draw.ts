import { HEIGHT, WIDTH, seeded } from '../../../shared/geometry';
import type { ArcFit, DecayEvent, DecaySample, DecaySolution, MassCandidate, Point } from '../../../shared/types';

const ink = { mother: '#f7c783', a: '#79e8cc', b: '#e6a2c3' } as const;
const grainRandom = seeded(97);
const grain = Array.from({ length: 1800 }, () => [grainRandom() * WIDTH, grainRandom() * HEIGHT, grainRandom() * .3]);

interface Plate {
  event: DecayEvent; solution: DecaySolution; candidate: MassCandidate | null; grid: boolean; showGhost: boolean;
  showReconstructed: boolean;
}

/** Draw the fitted arc through its own samples, so the overlay matches what was fitted. */
function arcPoints(fit: ArcFit): Point[] {
  return fit.arc;
}

export function drawDecayPlate(ctx: CanvasRenderingContext2D, plate: Plate) {
  const gradient = ctx.createRadialGradient(600, 300, 60, 500, 330, 700);
  gradient.addColorStop(0, '#17382f');
  gradient.addColorStop(.7, '#0d201b');
  gradient.addColorStop(1, '#081410');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  for (const [x, y, alpha] of grain) {
    ctx.fillStyle = `rgba(180,230,198,${alpha * .22})`;
    ctx.fillRect(x, y, 1, 1);
  }
  if (plate.grid) {
    ctx.strokeStyle = '#699a8b26';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 50; x < WIDTH; x += 50) { ctx.moveTo(x, 0); ctx.lineTo(x, HEIGHT); }
    for (let y = 55; y < HEIGHT; y += 55) { ctx.moveTo(0, y); ctx.lineTo(WIDTH, y); }
    ctx.stroke();
  }

  /* Fitted arcs: one per track, colored by branch. Hidden in raw-observation mode. */
  for (const fit of plate.showReconstructed ? plate.solution.fits : []) {
    const points = arcPoints(fit);
    ctx.strokeStyle = ink[fit.trackId];
    ctx.globalAlpha = .42;
    ctx.lineWidth = 5;
    ctx.beginPath();
    points.forEach((point, i) => i ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
    ctx.stroke();
    ctx.globalAlpha = .95;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  /* Raw samples; locked samples get a ring. */
  for (const track of plate.event.tracks) {
    for (let index = 0; index < track.samples.length; index++) {
      const sample: DecaySample = track.samples[index];
      ctx.beginPath();
      ctx.arc(sample.x, sample.y, sample.locked ? 4.6 : 2.4, 0, Math.PI * 2);
      if (sample.locked) { ctx.strokeStyle = '#fff0af'; ctx.lineWidth = 1.6; ctx.stroke(); }
      ctx.fillStyle = ink[track.id];
      ctx.globalAlpha = sample.locked ? .95 : .55;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  /* Vertex candidate, and the mother gap when the two disagree. */
  const vertex = plate.solution.vertex.vertex;
  if (plate.showReconstructed) {
    ctx.strokeStyle = plate.solution.verdict === 'decay' ? '#c7ffe6' : '#ffc9a3';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(vertex.x, vertex.y, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(vertex.x - 13, vertex.y); ctx.lineTo(vertex.x + 13, vertex.y);
    ctx.moveTo(vertex.x, vertex.y - 13); ctx.lineTo(vertex.x, vertex.y + 13); ctx.stroke();
  }

  if (plate.showReconstructed && plate.solution.verdict !== 'decay') {
    ctx.strokeStyle = '#ffb38f';
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1;
    for (const fit of plate.solution.visible) {
      ctx.beginPath(); ctx.moveTo(fit.terminal.x, fit.terminal.y); ctx.lineTo(vertex.x, vertex.y); ctx.stroke();
    }
    const mother = plate.solution.mother;
    if (mother) { ctx.beginPath(); ctx.moveTo(mother.terminal.x, mother.terminal.y); ctx.lineTo(vertex.x, vertex.y); ctx.stroke(); }
    ctx.setLineDash([]);
  }

  if (plate.showGhost && plate.candidate) {
    ctx.strokeStyle = '#9db8ff';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    plate.candidate.trajectory.forEach((point, i) => i ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#9db8ff';
    ctx.font = '11px monospace';
    ctx.fillText(`m≈${Math.round(plate.candidate.mass)} MeV`, plate.candidate.trajectory[4].x + 6, plate.candidate.trajectory[4].y);
  }

  ctx.font = '12px monospace';
  const verdictLabel = plate.solution.verdict === 'decay' ? '共同顶点 · 衰变' : plate.solution.verdict === 'brush' ? '擦肩 · 非衰变' : '不守恒 · 待核';
  ctx.fillStyle = plate.solution.verdict === 'decay' ? '#a6f4cf' : plate.solution.verdict === 'brush' ? '#ffd0a8' : '#ffc1c1';
  ctx.fillText(verdictLabel, 20, 26);
  ctx.fillStyle = '#83ac9e';
  ctx.fillText('0', 22, HEIGHT - 16);
  ctx.fillText('100 mm', WIDTH - 86, HEIGHT - 16);
}
