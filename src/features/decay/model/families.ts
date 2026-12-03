import type { Point } from '../../../shared/types';

/** A decay family: mother and two visible daughters plus the unseen carrier's default mass. */
export interface MassEntry { symbol: string; mass: number; charge: -2 | -1 | 0 | 1 | 2; label: string }

export interface Family {
  id: string; label: string; mother: MassEntry;
  visible: [MassEntry, MassEntry]; invisible: MassEntry;
}

export const families: Family[] = [
  { id: 'kaon', label: '轻母态', mother: { symbol: 'K⁺', mass: 493.7, charge: 1, label: 'K 介子' },
    visible: [{ symbol: 'π⁺', mass: 139.6, charge: 1, label: 'π 介子' }, { symbol: 'π⁻', mass: 139.6, charge: -1, label: 'π 介子' }],
    invisible: { symbol: 's', mass: 0, charge: 1, label: '不成像，可带电荷' } },
  { id: 'charm', label: '中母态', mother: { symbol: 'D⁺', mass: 1869.7, charge: 1, label: 'D 介子' },
    visible: [{ symbol: 'π⁺', mass: 139.6, charge: 1, label: 'π 介子' }, { symbol: 'π⁻', mass: 139.6, charge: -1, label: 'π 介子' }],
    invisible: { symbol: 's', mass: 0, charge: 1, label: '不成像，可带电荷' } },
];

/** Catalogue of carrier masses probed by the reconstruction. */
export const massCatalogue: { mass: number; label: string }[] = [
  { mass: 0, label: 'ν / γ' }, { mass: 105.7, label: 'μ' }, { mass: 139.6, label: 'π±' },
  { mass: 493.7, label: 'K±' }, { mass: 938.3, label: 'p' }, { mass: 1115.7, label: 'Λ' },
  { mass: 1776.9, label: 'τ' }, { mass: 1869.7, label: 'D±' },
];

export const familyOf = (id: string): Family => families.find(family => family.id === id) ?? families[0];

/** Highest carrier mass that the family can produce at rest. */
export const carrierCeiling = (family: Family): number =>
  Math.max(0, family.mother.mass - family.visible[0].mass - family.visible[1].mass - 1);

export const midpoint = (points: Point[]): Point => ({
  x: points.reduce((sum, point) => sum + point.x, 0) / Math.max(1, points.length),
  y: points.reduce((sum, point) => sum + point.y, 0) / Math.max(1, points.length),
});
