import type { ScenarioKind } from '../../../shared/types';
import { initialSynthesis, type SynthesisConfig } from './synthesis';

/**
 * The two near-identical experiments: A has a genuine shared vertex; B differs only by a small
 * transverse offset at the decay point, so the projected tracks appear to cross.
 */
export function scenarioPreset(scenario: ScenarioKind, base: SynthesisConfig = initialSynthesis): SynthesisConfig {
  return { ...base, scenario, offset: scenario === 'brush' ? 13 : 0 };
}

export const scenarioNote: Record<ScenarioKind, string> = {
  shared: '实验 A：母轨终点与两条可见支路共用顶点。',
  brush: '实验 B：与 A 外观近似，但端点错开；投影交叉只是擦肩。',
};
