import { useMemo, useState } from 'react';
import type { DecayEndpointRecord, DecayEvent, MassCandidate, ReconstructionOptions, ScenarioKind, TrackId } from '../../../shared/types';
import { families, carrierCeiling, familyOf } from '../model/families';
import { initialSynthesis, type SynthesisConfig, synthesise } from '../model/synthesis';
import { scenarioPreset } from '../model/scenarios';
import { solveEvent, solveArchive } from '../lib/solve';
import { DecayChamber } from './DecayChamber';
import { DecayPanel } from './DecayPanel';
import { DecayCompare } from './DecayCompare';

const initialOptions: ReconstructionOptions = { strength: 0.72, errors: { mother: 0.35, a: 0.35, b: 0.35 } };

type LockMap = Record<string, boolean>;

function applyLocks(event: DecayEvent, locks: LockMap): DecayEvent {
  return {
    ...event,
    tracks: event.tracks.map(track => ({
      ...track,
      samples: track.samples.map((sample, index) => ({ ...sample, locked: locks[`${track.id}:${index}`] ?? false })),
    })),
  };
}

interface Snapshot { config: SynthesisConfig; options: ReconstructionOptions; locks: LockMap }

export function DecayLab() {
  const [snapshot, setSnapshot] = useState<Snapshot>({ config: initialSynthesis, options: initialOptions, locks: {} });
  const [choice, setChoice] = useState<number | null>(null);
  const [side, setSide] = useState<ScenarioKind>('shared');
  const [view, setView] = useState({ grid: true, ghost: true, reconstructed: true });

  /* Side switch only changes the vertex offset: both experiments otherwise look the same. */
  const build = (scenario: ScenarioKind, config = snapshot.config) =>
    applyLocks(synthesise(scenarioPreset(scenario, config), snapshot.options.strength), snapshot.locks);

  const event = useMemo(() => build(side), [side, snapshot]);
  const solution = useMemo(() => solveEvent(event, snapshot.options), [event, snapshot.options]);
  const sharedEvent = useMemo(() => build('shared'), [snapshot]);
  /* Both experiments share every knob except the vertex offset, so they look nearly identical. */
  const sharedSolution = useMemo(() => solveEvent(sharedEvent, snapshot.options), [sharedEvent, snapshot.options]);
  const brushEvent = useMemo(() => build('brush'), [snapshot]);
  const brushSolution = useMemo(() => solveEvent(brushEvent, snapshot.options), [brushEvent, snapshot.options]);
  /* The archive also receives a branch-swapped copy of the shared event: it must not add a second decay. */
  const archive = useMemo(() => {
    const swapped = { ...sharedEvent, id: `${sharedEvent.id}-swap`,
      tracks: sharedEvent.tracks.map(track => track.id === 'a' ? { ...track, id: 'b' as const }
        : track.id === 'b' ? { ...track, id: 'a' as const } : track) };
    /* The swapped copy exercises dedupe but must not add records of its own. */
    return solveArchive([sharedEvent, swapped, brushEvent], snapshot.options);
  }, [sharedEvent, brushEvent, snapshot.options]);
  const multiple = useMemo(() => [sharedSolution, brushSolution].some(s => s.verdict === 'decay' && s.masses.multiple), [sharedSolution, brushSolution]);
  /* `null` means auto: follow the nominal mass of the current solution. */
  const resolvedMass = choice ?? solution.masses.nominal;
  const candidate: MassCandidate | null = resolvedMass === null ? null
    : solution.masses.candidates.find(entry => entry.mass === resolvedMass) ?? null;

  function updateConfig(next: SynthesisConfig) {
    setSnapshot(current => ({ ...current, config: next }));
    setChoice(null);
  }
  function switchSide(next: ScenarioKind) {
    setSide(next);
    setChoice(null);
  }
  function updateOptions(next: ReconstructionOptions) {
    setSnapshot(current => ({ ...current, options: next }));
  }
  function toggleAt(trackId: TrackId, index: number) {
    setSnapshot(current => {
      const key = `${trackId}:${index}`;
      return { ...current, locks: { ...current.locks, [key]: !current.locks[key] } };
    });
    setChoice(null);
  }
  function reset() {
    setSnapshot({ config: initialSynthesis, options: initialOptions, locks: {} });
    setChoice(null);
  }
  /* Replay uses the exact synthesis seed, so the fit signature can be compared with the archive. */
  /* Replay reuses the stored seed/field, then re-solves; the user can compare signatures by eye. */
  function replay(record: DecayEndpointRecord) {
    const family = familyOf(record.familyId);
    setSnapshot(current => ({ ...current, config: {
      ...current.config, seed: record.seed, familyId: record.familyId,
      carrierMass: Math.min(record.candidateMass, carrierCeiling(family)),
    }, options: { ...current.options, strength: record.strength } }));
    setSide(record.scenario);
    setChoice(record.candidateMass);
  }

  return <div className="decay-lab">
    <div className="decay-head">
      <div>
        <span className="edition mono">DECAY RECONSTRUCTION / 020</span>
        <h2>母轨消失与不成像产物</h2>
      </div>
      <div className="segment decay-side">
        <button aria-pressed={side === 'shared'} onClick={() => switchSide('shared')}>实验 A · 共同顶点</button>
        <button aria-pressed={side === 'brush'} onClick={() => switchSide('brush')}>实验 B · 擦肩</button>
      </div>
    </div>
    <div className="decay-grid">
      <DecayChamber event={event} solution={solution} candidate={view.ghost ? candidate : null}
        grid={view.grid} ghost={view.ghost} showReconstructed={view.reconstructed}
        onGrid={() => setView(v => ({ ...v, grid: !v.grid }))}
        onGhost={() => setView(v => ({ ...v, ghost: !v.ghost }))}
        onToggleView={() => setView(v => ({ ...v, reconstructed: !v.reconstructed }))}
        onPickSample={toggleAt} />
      <DecayPanel synthesis={snapshot.config} options={snapshot.options} event={event} solution={solution}
        candidate={view.ghost ? candidate : null} records={archive.records} auto={choice === null}
        onSynthesis={updateConfig} onOptions={updateOptions}
        onCandidate={mass => { setChoice(mass); setView(v => ({ ...v, ghost: true })); }}
        onLock={toggleAt} onReset={reset}
        onResolve={() => setChoice(null)} />
    </div>
    <DecayCompare shared={sharedSolution} brush={brushSolution} pick={switchSide} />
    {(archive.records.length > 0 || multiple) && <section className="section decay-archive">
      <h3>端点记录 <span className="badge mono">{archive.records.length}</span>{archive.swapMerged > 0 && <span className="badge mono">合并 {archive.swapMerged} 次互换</span>}</h3>
      <p className="hint-line">多解时保存全部通过的运动学端点；每条记录可用原始种子与磁场重放，签名应一致。等价支路互换已在归档时合并。</p>
      <div className="record-table">
        {archive.records.map(record => <button key={record.id} className={`record-line${record.scenario === side && record.candidateMass === resolvedMass ? ' current' : ''}`}
          onClick={() => replay(record)}>
          <span className="mono">{record.scenario === 'shared' ? 'A' : 'B'} · {families.find(f => f.id === record.familyId)?.label}</span>
          <span className="mono">种子 {record.seed} · B {record.strength.toFixed(2)} T</span>
          <span className="mono">m ≈ {Math.round(record.candidateMass)} MeV</span>
          <span className="mono ellipsis">{record.signature}</span>
          <em>重放</em>
        </button>)}
        {archive.records.length === 0 && <p className="empty">当前没有通过守恒检验的端点。</p>}
      </div>
    </section>}
    <p className="decay-foot mono">逐条拟合 → 共同顶点判决 → 动量/能量闭合 → 候选质量扫描</p>;
  </div>;
}
