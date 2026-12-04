import type { Vitals } from '../shared/types';

/** Diastolic must be below systolic (both 0 is fine: no BP, e.g. VSA). */
export const vitalsValid = (v: Pick<Vitals, 'sys' | 'dia'>) => v.sys === 0 ? v.dia === 0 : v.dia < v.sys;

/** Clamp to the field's range and round to its step (0.1 for temperature). */
export function clampToField(n: number, min: number, max: number, step: number): number {
  const c = Math.min(max, Math.max(min, n));
  const decimals = step < 1 ? String(step).split('.')[1]?.length ?? 1 : 0;
  return Number((Math.round(c / step) * step).toFixed(decimals));
}
