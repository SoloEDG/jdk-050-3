export type Species = 'electron' | 'positron' | 'alpha';
export type SourceMode = Species | 'mixed';
export type FieldLayout = 'uniform' | 'split' | 'off';
export type Charge = 'negative' | 'positive' | 'unclear';
export type ScenarioKind = 'shared' | 'brush';
export type Verdict = 'decay' | 'brush' | 'inconsistent';
export type TrackId = 'mother' | 'a' | 'b';

export interface Point { x: number; y: number }
export interface SourceConfig { mode: SourceMode; count: number; energy: number; spread: number; seed: number }
export interface FieldConfig { layout: FieldLayout; strength: number; split: number }
export interface DetectorConfig { threshold: number; resolution: number; exposure: number }
export interface Experiment { source: SourceConfig; field: FieldConfig; detector: DetectorConfig }
export interface Particle {
  id: number; species: Species; position: Point; angle: number; momentum: number; emitted: number
}
export interface TrackPoint extends Point { time: number; signal: number }
export interface Trajectory { particle: Particle; points: TrackPoint[] }
export interface Hit extends TrackPoint { key: string; merged: number }
export interface Detection {
  id: string; points: Hit[]; charge: Charge; confidence: number; radius: number | null; merged: number
}
export interface Mark { id: string; hitKey: string; at: Point; time: number; text: string; configKey: string }
export interface Trial { version: 1; id: string; title: string; created: string; experiment: Experiment; time: number; marks: Mark[]; count: number }

/** A locked sample is a calibration anchor: it carries more weight in the per-track fit. */
export interface DecaySample {
  x: number; y: number; time: number; sigma: number; locked: boolean;
  segment: 'head' | 'middle' | 'tail';
}
export interface DecayTrack {
  id: TrackId; role: 'mother' | 'visible'; label: string; symbol: string; mass: number;
  charge: -2 | -1 | 0 | 1 | 2; samples: DecaySample[];
}
export interface DecayEvent {
  id: string; seed: number; scenario: ScenarioKind; familyId: string; motherMass: number;
  truthVertex: Point; origin: Point; heading: number;
  tracks: DecayTrack[]; timeWindow: [number, number]; carrierMass: number; decayTime: number;
  truth: { mother: number; a: number; b: number; carrier: number; carrierAngle: number; angleA: number; angleB: number };
}
export interface ReconstructionOptions { strength: number; errors: Record<TrackId, number> }
export interface ArcFit {
  trackId: TrackId; role: 'mother' | 'visible'; label: string; symbol: string; mass: number;
  charge: Charge; chargeSign: -1 | 1; neutral: boolean;
  center: Point; radius: number; curvature: number; momentum: number; momentumSigma: number;
  direction: number; terminal: Point; start: Point; end: Point;
  sigma: number; locked: number; count: number; residual: number; arc: Point[];
}
export interface VertexLine { trackId: TrackId; distance: number; sigma: number; weight: number }
export interface VertexFit {
  vertex: Point; chi2: number; dof: number; pull: number; spread: number;
  lines: VertexLine[]; pass: boolean;
}
export interface MissingSolution {
  px: number; py: number; magnitude: number; direction: number; energy: number;
  mass2: number; mass2Sigma: number; mass: number | null; sigma: number; applicable: boolean; pass: boolean;
}
export interface MassCandidate {
  mass: number; label: string; allowed: boolean; margin: number; momentum: number;
  direction: number; energy: number; trajectory: Point[];
}
export interface MassScan {
  nominal: number | null; interval: [number, number] | null; candidates: MassCandidate[]; multiple: boolean;
}
export interface DecayEndpointRecord {
  version: 1; id: string; created: string; scenario: ScenarioKind; familyId: string;
  seed: number; strength: number; motherMass: number; vertex: Point; candidateMass: number;
  tracks: { trackId: TrackId; symbol: string; mass: number; charge: Charge; curvature: number;
    momentum: number; momentumSigma: number; direction: number; sigma: number; start: Point; end: Point }[];
  invisible: { mass: number; direction: number; momentum: number; energy: number };
  chi2: number; signature: string;
}
export interface DecaySolution {
  id: string; scenario: ScenarioKind; verdict: Verdict; familyId: string; motherMass: number;
  vertex: VertexFit; fits: ArcFit[]; mother: ArcFit | null; visible: ArcFit[];
  missing: MissingSolution; masses: MassScan;
  chargeResidual: number; notes: string[]; signature: string; canonical: string;
  swapMerged: number; records: DecayEndpointRecord[];
}
