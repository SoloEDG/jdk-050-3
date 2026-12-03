import { FlaskConical, Lock, Unlock, RefreshCw, GitCompareArrows, Ghost, ScanSearch } from 'lucide-react';
import { useState } from 'react';
import type { DecayEndpointRecord, DecayEvent, DecaySolution, MassCandidate, ReconstructionOptions, ScenarioKind, TrackId } from '../../../shared/types';
import { families, familyOf } from '../model/families';
import type { SynthesisConfig } from '../model/synthesis';
import { scenarioNote } from '../model/scenarios';
import { fitLabel, formatInterval } from '../lib/view';

interface Props {
  synthesis: SynthesisConfig;
  options: ReconstructionOptions;
  event: DecayEvent;
  solution: DecaySolution;
  candidate: MassCandidate | null;
  records: DecayEndpointRecord[];
  auto: boolean;
  onSynthesis: (value: SynthesisConfig) => void;
  onOptions: (value: ReconstructionOptions) => void;
  onCandidate: (mass: number | null) => void;
  onLock: (trackId: TrackId, index: number) => void;
  onReset: () => void;
  onResolve: () => void;
}

const scenarioLabels: Record<ScenarioKind, string> = { shared: '共同顶点', brush: '仅投影擦肩' };
const verdictLabels = { decay: '衰变', brush: '不构成衰变', inconsistent: '守恒不成立' } as const;

export function DecayPanel(props: Props) {
  const { synthesis, options, event, solution, candidate, records, auto } = props;
  const [errorTrack, setErrorTrack] = useState<TrackId>('mother');
  const family = familyOf(synthesis.familyId);
  const ceiling = Math.max(0, family.mother.mass - family.visible[0].mass - family.visible[1].mass - 2);
  return <section className="section decay-panel" aria-label="衰变重建区">
    <h2><FlaskConical size={17}/> 衰变重建区</h2>
    <div className="segment" aria-label="合成演出">
      <button type="button" aria-pressed="true">合成演出</button>
      <button type="button" className="icon" onClick={props.onReset} aria-label="重置合成" title="重置合成"><RefreshCw size={14}/></button>
    </div>
    <label className="line-field"><span>已知质量族</span>
      <select aria-label="已知质量族" value={synthesis.familyId} onChange={e => props.onSynthesis({ ...synthesis, familyId: e.target.value })}>
        {families.map(entry => <option key={entry.id} value={entry.id}>{entry.label} · {entry.mother.symbol}</option>)}
      </select>
    </label>
    <div className="segment" aria-label="顶点情形">
      {(Object.keys(scenarioLabels) as ScenarioKind[]).map(scenario =>
        <button key={scenario} aria-pressed={synthesis.scenario === scenario} title={scenarioNote[scenario]}
          onClick={() => props.onSynthesis({ ...synthesis, scenario, offset: scenario === 'brush' ? 13 : 0 })}>{scenarioLabels[scenario]}</button>)}
    </div>
    <label className="range-label"><span>不成像产物 <output>{synthesis.carrierMass.toFixed(1)} MeV</output></span>
      <input aria-label="不成像产物质量" type="range" min={0} max={ceiling} step={1} value={Math.min(synthesis.carrierMass, ceiling)}
        onChange={e => props.onSynthesis({ ...synthesis, carrierMass: +e.target.value })}/></label>
    <label className="range-label"><span>母轨能量 <output>{synthesis.energy.toFixed(2)}</output></span>
      <input aria-label="母轨能量" type="range" min={.5} max={2.2} step={.05} value={synthesis.energy}
        onChange={e => props.onSynthesis({ ...synthesis, energy: +e.target.value })}/></label>
    <label className="range-label"><span>样点噪声 <output>{synthesis.scatter.toFixed(2)}</output></span>
      <input aria-label="样点噪声" type="range" min={.15} max={1.4} step={.05} value={synthesis.scatter}
        onChange={e => props.onSynthesis({ ...synthesis, scatter: +e.target.value })}/></label>
    <label className="line-field"><span>观测误差归属</span>
      <select aria-label="观测误差归属" value={errorTrack} onChange={e => setErrorTrack(e.target.value as TrackId)}>
        <option value="mother">母轨</option><option value="a">支路 A</option><option value="b">支路 B</option>
      </select>
    </label>
    <label className="range-label"><span>{errorTrack === 'mother' ? '母轨' : errorTrack === 'a' ? '支路 A' : '支路 B'}观测误差 <output>{options.errors[errorTrack].toFixed(2)} mm</output></span>
      <input aria-label="观测误差" type="range" min={.1} max={2} step={.05} value={options.errors[errorTrack]}
        onChange={e => props.onOptions({ ...options, errors: { ...options.errors, [errorTrack]: +e.target.value } })}/></label>
    <label className="line-field"><span>磁场强度</span>
      <input aria-label="磁场强度" type="number" min={-1.5} max={1.5} step={.01} value={options.strength}
        onChange={e => props.onOptions({ ...options, strength: Math.max(-1.5, Math.min(1.5, Number(e.target.value) || 0)) })}/></label>

    <div className={`decay-verdict ${solution.verdict}`} data-testid="decay-verdict">
      <GitCompareArrows size={14}/>
      <span><strong>{verdictLabels[solution.verdict]}</strong><small>{scenarioLabels[event.scenario]}</small></span>
      <b className="mono">{solution.verdict === 'brush' ? `${solution.vertex.spread.toFixed(0)} mm` : solution.vertex.pull.toFixed(2)}</b>
    </div>
    <ul className="decay-notes">{solution.notes.map((note, index) => <li key={index}>{note}</li>)}</ul>

    {solution.vertex.lines.length > 0 && <div className="vertex-block">
      <div className="mass-head"><GitCompareArrows size={13}/> 顶点会聚 <b className="mono">χ²/ndf {solution.vertex.chi2.toFixed(1)} / {solution.vertex.dof}</b></div>
      {solution.vertex.lines.map(line => <div key={line.trackId} className="line-row">
        <span>{line.trackId === 'mother' ? '母轨终点' : line.trackId === 'a' ? '支路 A 起点' : '支路 B 起点'}</span>
        <small className="mono">{line.distance.toFixed(2)} mm</small>
      </div>)}
      {!solution.vertex.pass && <p className="mass-warn">端点离散超出误差：这些线只是投影上交叉，不能记为同一顶点。</p>}
    </div>}

    <div className="fits" aria-label="逐条拟合">
      {solution.fits.map(fit => <div key={fit.trackId} className={`fit-row ${fit.trackId}`}>
        <span className="fit-head"><i/>{fitLabel(fit)}<small>{fit.locked}/{fit.count} 锁定</small></span>
        <span className="mono">p {fit.momentum.toFixed(2)}<small> ±{fit.momentumSigma.toFixed(2)}</small></span>
        <button className="icon" aria-label={`${fit.locked ? '解锁' : '锁定'}${fit.label}`} title="锁定/解锁中段样点" onClick={() => {
          const track = event.tracks.find(item => item.id === fit.trackId);
          if (track) props.onLock(fit.trackId, Math.floor(track.samples.length / 2));
        }}>{fit.locked ? <Unlock size={13}/> : <Lock size={13}/>}</button>
      </div>)}
    </div>

    {solution.masses.interval && solution.verdict !== 'brush' && <div className="mass-scan">
      <div className="mass-head"><Ghost size={13}/> 候选质量 <b className="mono">{formatInterval(solution.masses.interval)}</b>{auto && <em className="auto-tag">自动匹配最近质量</em>}</div>
      <div className="mass-list">
        {solution.masses.candidates.map(entry => <button key={entry.mass}
          className={`mass-chip${entry.allowed ? ' allowed' : ''}${candidate?.mass === entry.mass ? ' chosen' : ''}`}
          aria-pressed={candidate?.mass === entry.mass}
          onClick={() => props.onCandidate(candidate?.mass === entry.mass ? null : entry.mass)}>
          <span>{entry.label}</span><small className="mono">{Math.round(entry.mass)}</small>
        </button>)}
      </div>
      {solution.masses.multiple && <p className="mass-warn">区间内有多个质量同时通过；点击任一候选可切换对应轨迹回看，端点记录全部保留。</p>}
    </div>}

    {records.length > 0 && <div className="record-list" aria-label="端点记录">
      {records.map(record => <div key={record.id} className="endpoint-row">
        <span className="mono">m ≈ {Math.round(record.candidateMass)}</span>
        <span>{record.scenario === 'shared' ? '共同顶点' : '擦肩'}</span>
        <span className="mono ellipsis">{record.id}</span>
      </div>)}
    </div>}
    {solution.missing.applicable && <div className="closure-block">
      <div className="mass-head"><GitCompareArrows size={13}/> 守恒闭合</div>
      <div className="closure-row"><span>缺失动量 |p_C|</span><small className="mono">{solution.missing.magnitude.toFixed(2)}</small></div>
      <div className="closure-row"><span>缺能量 E_C</span><small className={`mono ${solution.missing.pass ? '' : 'bad'}`}>{solution.missing.energy.toFixed(2)}</small></div>
      <div className="closure-row"><span>E−|p| 裕度</span><small className="mono">{(solution.missing.energy - solution.missing.magnitude).toFixed(2)} ± {solution.missing.sigma.toFixed(2)}</small></div>
      <div className="closure-row"><span>隐含质量</span><small className="mono">{solution.missing.mass === null ? '低于阈值（视作无质量）' : `${solution.missing.mass.toFixed(0)} MeV`}</small></div>
    </div>}

    <div className="decay-actions">
      <button type="button" onClick={props.onResolve}><ScanSearch size={13}/> 回到自动候选</button>
      <small>{solution.records.length} 条端点记录 · {solution.fits.length} 条拟合</small>
    </div>
    <p className="hint-line">点击画布样点可锁定/解锁该弧段；锁定样本在逐条拟合中权重更高。</p>
  </section>;
}
