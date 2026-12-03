import type { Visibility, VisibilityKey } from './types';

/**
 * What the instructor confirms the learner has done. Each procedure reveals every value and
 * waveform that the sensor provides on a real monitor.
 */
export type ProcedureId = 'pads' | 'leads' | 'spo2' | 'cuff' | 'etco2' | 'temp';

export interface Procedure {
  id: ProcedureId;
  label: string;
  hint: string;
  reveals: VisibilityKey[];
}

export const PROCEDURES: Procedure[] = [
  { id: 'pads', label: 'Defib pads applied', hint: 'Pads ECG; Analyze, Charge and Shock work', reveals: ['pads'] },
  { id: 'leads', label: '3-lead ECG attached', hint: 'ECG trace + heart rate', reveals: ['ecg', 'hr'] },
  { id: 'spo2', label: 'SpO2 probe on', hint: 'SpO2 + pleth wave (+ pulse rate)', reveals: ['spo2', 'pleth', 'hr'] },
  { id: 'cuff', label: 'BP cuff on', hint: 'NIBP readings', reveals: ['nibp'] },
  { id: 'etco2', label: 'EtCO2 line connected', hint: 'EtCO2, capnography + resp rate', reveals: ['etco2', 'capno', 'rr'] },
  { id: 'temp', label: 'Temp probe on', hint: 'Temperature', reveals: ['temp'] },
];

/** A procedure counts as done when everything it reveals (except shared HR) is visible. */
export function procedureDone(v: Visibility, p: Procedure): boolean {
  return p.reveals.filter((k) => k !== 'hr').every((k) => v[k]);
}

export function doneProcedures(v: Visibility): ProcedureId[] {
  return PROCEDURES.filter((p) => procedureDone(v, p)).map((p) => p.id);
}

/** Build the visibility map from the set of completed procedures. */
export function visibilityFor(done: Iterable<ProcedureId>): Visibility {
  const set = new Set(done);
  const v: Visibility = { ecg: false, hr: false, spo2: false, pleth: false, nibp: false, rr: false, etco2: false, capno: false, temp: false, pads: false };
  for (const p of PROCEDURES) if (set.has(p.id)) for (const k of p.reveals) v[k] = true;
  return v;
}
