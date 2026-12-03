import type { RhythmId } from './types';

export interface RhythmInfo {
  id: RhythmId;
  label: string;
  /** Short label for logs and the monitor. */
  short: string;
  /** Produces a palpable pulse / perfusion (pleth, NIBP, SpO2 readable). */
  hasPulse: boolean;
  /** An AED algorithm would advise a shock. */
  shockable: boolean;
  /** Organised electrical activity a monitor can count (HR numeric shown). */
  countable: boolean;
  defaultHr: number;
  hrRange: [number, number];
}

export const RHYTHMS: Record<RhythmId, RhythmInfo> = {
  nsr: { id: 'nsr', label: 'Normal sinus rhythm', short: 'NSR', hasPulse: true, shockable: false, countable: true, defaultHr: 78, hrRange: [60, 100] },
  sinus_brady: { id: 'sinus_brady', label: 'Sinus bradycardia', short: 'Sinus brady', hasPulse: true, shockable: false, countable: true, defaultHr: 44, hrRange: [20, 59] },
  sinus_tachy: { id: 'sinus_tachy', label: 'Sinus tachycardia', short: 'Sinus tach', hasPulse: true, shockable: false, countable: true, defaultHr: 124, hrRange: [101, 180] },
  afib: { id: 'afib', label: 'Atrial fibrillation', short: 'AFib', hasPulse: true, shockable: false, countable: true, defaultHr: 112, hrRange: [40, 180] },
  aflutter: { id: 'aflutter', label: 'Atrial flutter', short: 'Flutter', hasPulse: true, shockable: false, countable: true, defaultHr: 150, hrRange: [60, 160] },
  svt: { id: 'svt', label: 'Supraventricular tachycardia', short: 'SVT', hasPulse: true, shockable: false, countable: true, defaultHr: 190, hrRange: [150, 250] },
  vt_pulse: { id: 'vt_pulse', label: 'Ventricular tachycardia (with pulse)', short: 'VT w/ pulse', hasPulse: true, shockable: true, countable: true, defaultHr: 170, hrRange: [120, 250] },
  vt_pulseless: { id: 'vt_pulseless', label: 'Pulseless ventricular tachycardia', short: 'pVT', hasPulse: false, shockable: true, countable: true, defaultHr: 190, hrRange: [120, 250] },
  vf_coarse: { id: 'vf_coarse', label: 'Ventricular fibrillation (coarse)', short: 'Coarse VF', hasPulse: false, shockable: true, countable: false, defaultHr: 0, hrRange: [0, 0] },
  vf_fine: { id: 'vf_fine', label: 'Ventricular fibrillation (fine)', short: 'Fine VF', hasPulse: false, shockable: true, countable: false, defaultHr: 0, hrRange: [0, 0] },
  asystole: { id: 'asystole', label: 'Asystole', short: 'Asystole', hasPulse: false, shockable: false, countable: false, defaultHr: 0, hrRange: [0, 0] },
  pea: { id: 'pea', label: 'Pulseless electrical activity', short: 'PEA', hasPulse: false, shockable: false, countable: true, defaultHr: 60, hrRange: [20, 140] },
};

export const RHYTHM_LIST: RhythmInfo[] = Object.values(RHYTHMS);

export function rhythmInfo(id: RhythmId): RhythmInfo {
  return RHYTHMS[id] ?? RHYTHMS.nsr;
}
