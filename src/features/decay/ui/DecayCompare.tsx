import { Columns2 } from 'lucide-react';
import type { DecaySolution } from '../../../shared/types';

interface Props { shared: DecaySolution; brush: DecaySolution; pick: (side: 'shared' | 'brush') => void }

const label = { decay: '衰变', brush: '不构成衰变', inconsistent: '守恒不成立' } as const;

function summary(solution: DecaySolution): string {
  if (solution.verdict === 'brush') return `端点离散 ${solution.vertex.spread.toFixed(0)} mm，母轨未在此终止`;
  const interval = solution.masses.interval;
  return `共同顶点 ${solution.vertex.pull.toFixed(2)}σ，质量区间 ${interval ? `${Math.round(interval[0])}–${Math.round(interval[1])} MeV` : '—'}`;
}

/** Side-by-side read-out of the two near-identical-looking experiments. */
export function DecayCompare({ shared, brush, pick }: Props) {
  return <section className="section decay-compare" aria-label="对照实验">
    <h2><Columns2 size={17}/> 对照：共同顶点 vs 擦肩</h2>
    <div className="compare-grid">
      {([
        { side: 'shared', title: '实验 A：同一顶点', solution: shared },
        { side: 'brush', title: '实验 B：只是擦肩', solution: brush },
      ] as const).map(entry => <button key={entry.side} className={`compare-card ${entry.solution.verdict}`} onClick={() => pick(entry.side)}>
        <span className="compare-title">{entry.title}</span>
        <strong data-testid={`compare-${entry.side}`}>{label[entry.solution.verdict]}</strong>
        <small>{summary(entry.solution)}</small>
      </button>)}
    </div>
  </section>;
}
