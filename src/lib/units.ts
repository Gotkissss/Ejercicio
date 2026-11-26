import type { WeightUnit } from './types';

export const KG_PER_LB = 0.45359237;

export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : value * KG_PER_LB;
}

export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'kg' ? kg : kg / KG_PER_LB;
}

/** Redondea al incremento práctico de la unidad (0.5 kg o 1 lb). */
export function roundForUnit(value: number, unit: WeightUnit): number {
  const step = unit === 'kg' ? 0.5 : 1;
  return Math.round(value / step) * step;
}

export function formatWeight(kg: number | null | undefined, unit: WeightUnit): string {
  if (kg === null || kg === undefined) return '—';
  const v = roundForUnit(fromKg(kg, unit), unit);
  return `${Number.isInteger(v) ? v : v.toFixed(1)} ${unit}`;
}

/** Número sin unidad, para prellenar inputs. */
export function displayNumber(kg: number, unit: WeightUnit): string {
  const v = roundForUnit(fromKg(kg, unit), unit);
  return String(Number.isInteger(v) ? v : Number(v.toFixed(1)));
}

export function parseNumber(text: string): number | null {
  const n = Number(String(text).replace(',', '.').trim());
  return text.trim() === '' || !Number.isFinite(n) ? null : n;
}

export function localDate(ts: number = Date.now()): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}
