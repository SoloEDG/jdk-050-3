import { useEffect, useRef } from 'react';
import { Crosshair, Ghost, Grid2X2 } from 'lucide-react';
import { HEIGHT, WIDTH } from '../../../shared/geometry';
import type { DecayEvent, DecaySample, DecaySolution, MassCandidate, Point, TrackId } from '../../../shared/types';
import { drawDecayPlate } from './draw';

interface Props {
  event: DecayEvent; solution: DecaySolution; candidate: MassCandidate | null;
  grid: boolean; ghost: boolean; showReconstructed: boolean;
  onGrid: () => void; onGhost: () => void; onToggleView: () => void;
  onPickSample: (trackId: TrackId, index: number) => void;
}

function nearestSample(event: DecayEvent, point: Point): { trackId: TrackId; index: number } | null {
  let best = 12, hit: { trackId: TrackId; index: number } | null = null;
  for (const track of event.tracks) {
    track.samples.forEach((sample: DecaySample, index) => {
      const d = Math.hypot(sample.x - point.x, sample.y - point.y);
      if (d < best) { best = d; hit = { trackId: track.id, index }; }
    });
  }
  return hit;
}

export function DecayChamber({ event, solution, candidate, grid, ghost, showReconstructed, onGrid, onGhost, onToggleView, onPickSample }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    drawDecayPlate(context, { event, solution, candidate, grid, showGhost: ghost, showReconstructed });
  }, [event, solution, candidate, grid, ghost, showReconstructed]);

  return <section className="decay-chamber" aria-label="衰变成像">
    <div className="plate-toolbar">
      <h2><Crosshair size={17} /> 衰变重建区</h2>
      <div className="plate-tools">
        <button className="switch-button" aria-pressed={showReconstructed} onClick={onToggleView}>{showReconstructed ? '重建轨迹' : '原始样点'}</button>
        <button className="icon" aria-pressed={ghost} aria-label="显示不成像产物轨迹" title="不成像产物轨迹" onClick={onGhost} disabled={!candidate}><Ghost size={15} /></button>
        <button className="icon" aria-pressed={grid} aria-label="切换坐标网格" title="坐标网格" onClick={onGrid}><Grid2X2 size={15} /></button>
      </div>
    </div>
    <div className="plate">
      <canvas width={WIDTH} height={HEIGHT} ref={canvas} aria-label="衰变轨迹图" onClick={click => {
        const rect = click.currentTarget.getBoundingClientRect();
        const point = { x: (click.clientX - rect.left) * WIDTH / rect.width, y: (click.clientY - rect.top) * HEIGHT / rect.height };
        const hit = nearestSample(event, point);
        if (hit) onPickSample(hit.trackId, hit.index);
      }} />
      <div className="plate-corner"><i className={solution.verdict === 'decay' ? 'good' : 'warn'} />{solution.verdict === 'decay' ? 'shared vertex' : solution.verdict === 'brush' ? 'near miss' : 'unresolved'}</div>
    </div>
    <div className="plate-meta" data-testid="decay-sample-count">
      <span><i className="dot mother" />母轨</span>
      <span><i className="dot branch-a" />支路 A</span>
      <span><i className="dot branch-b" />支路 B</span>
      <span><i className="dot ghost" />不成像候选</span>
      <span className="mono stats">{event.tracks.reduce((sum, track) => sum + track.samples.length, 0)} 样点 · {solution.fits.reduce((sum, fit) => sum + fit.locked, 0)} 锁定</span>
    </div>
  </section>;
}
