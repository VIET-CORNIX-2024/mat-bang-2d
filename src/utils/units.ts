import { Unit } from '../types';

export const UNIT_LABELS: Record<Unit, string> = {
  mm: 'mm',
  cm: 'cm',
  m: 'm',
};

/** Internal world coordinate is always in centimeters (cm). */
export function fromCm(cm: number, unit: Unit): number {
  if (unit === 'mm') return cm * 10;
  if (unit === 'm') return cm / 100;
  return cm;
}

export function toCm(value: number, unit: Unit): number {
  if (unit === 'mm') return value / 10;
  if (unit === 'm') return value * 100;
  return value;
}

export function formatLength(cm: number, unit: Unit, withUnit = true): string {
  const val = fromCm(cm, unit);
  let text: string;
  if (unit === 'mm') {
    text = Math.round(val).toString();
  } else if (unit === 'cm') {
    const rounded = Math.round(val * 10) / 10;
    text = Number.isInteger(rounded) ? rounded.toString() : rounded.toFixed(1);
  } else {
    text = (Math.round(val * 100) / 100).toFixed(2);
  }
  return withUnit ? `${text} ${unit}` : text;
}

export function formatArea(cm2: number, unit: Unit): string {
  const m2 = cm2 / 10000;
  if (unit === 'mm') return `${Math.round(cm2 * 100).toLocaleString('vi-VN')} mm²`;
  if (unit === 'cm') return `${m2.toFixed(2)} m²`;
  return `${m2.toFixed(2)} m²`;
}

export function roundToGrid(val: number, gridCm: number): number {
  if (gridCm <= 0) return val;
  return Math.round(val / gridCm) * gridCm;
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36).slice(-3)}`;
}

export function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

/** Distance from point (px, py) to segment (x1, y1)-(x2, y2), plus normalized projection t in [0, 1] */
export function pointToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): { distance: number; t: number; projX: number; projY: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return { distance: Math.hypot(px - x1, py - y1), t: 0, projX: x1, projY: y1 };
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return { distance: Math.hypot(px - projX, py - projY), t, projX, projY };
}
