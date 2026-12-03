import type { ArcFit, DecayEndpointRecord } from '../../../shared/types';

export function recordLabel(record: DecayEndpointRecord): string {
  return `${record.scenario === 'shared' ? '共同顶点' : '擦肩'} · ${record.familyId} · m≈${Math.round(record.candidateMass)}`;
}

export function formatInterval(interval: [number, number] | null): string {
  return interval ? `${Math.round(interval[0])}–${Math.round(interval[1])} MeV` : '—';
}

export const fitLabel = (fit: ArcFit): string =>
  `${fit.symbol} · ${fit.charge === 'unclear' ? '待确认' : fit.charge === 'negative' ? '负' : '正'}`;
