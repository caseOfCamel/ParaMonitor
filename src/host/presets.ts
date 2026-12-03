import { ALL_VISIBLE, NONE_VISIBLE } from '../shared/scenario';
import type { Scenario } from '../shared/types';

/** The parts of a scenario a preset stores (no timestamps). */
export type PresetBody = Pick<
  Scenario,
  'rhythm' | 'amplitude' | 'artifact' | 'vitals' | 'visibility' | 'shockPlan' | 'analysisOverride' | 'nibpCycleSec' | 'alarmsEnabled'
>;

export interface Preset {
  id: string;
  name: string;
  builtIn?: boolean;
  body: PresetBody;
}

export const BUILT_IN_PRESETS: Preset[] = [
  {
    id: 'healthy',
    name: 'Healthy adult (all sensors on)',
    builtIn: true,
    body: {
      rhythm: 'nsr', amplitude: 1, artifact: 'none',
      vitals: { hr: 76, spo2: 98, sys: 122, dia: 78, rr: 14, etco2: 37, temp: 36.8 },
      visibility: { ...ALL_VISIBLE },
      shockPlan: { mode: 'stay', toRhythm: 'nsr', toHr: 80 },
      analysisOverride: 'auto', nibpCycleSec: 25, alarmsEnabled: true,
    },
  },
  {
    id: 'vf-arrest',
    name: 'VF arrest → ROSC after shock',
    builtIn: true,
    body: {
      rhythm: 'vf_coarse', amplitude: 1, artifact: 'none',
      vitals: { hr: 0, spo2: 70, sys: 0, dia: 0, rr: 0, etco2: 14, temp: 36.2 },
      visibility: { ...NONE_VISIBLE },
      shockPlan: { mode: 'convert', toRhythm: 'nsr', toHr: 96 },
      analysisOverride: 'auto', nibpCycleSec: 25, alarmsEnabled: true,
    },
  },
  {
    id: 'pvt',
    name: 'Pulseless VT (stays after shock)',
    builtIn: true,
    body: {
      rhythm: 'vt_pulseless', amplitude: 1, artifact: 'none',
      vitals: { hr: 190, spo2: 75, sys: 0, dia: 0, rr: 0, etco2: 16, temp: 36.5 },
      visibility: { ...NONE_VISIBLE, ecg: true },
      shockPlan: { mode: 'stay', toRhythm: 'nsr', toHr: 90 },
      analysisOverride: 'auto', nibpCycleSec: 25, alarmsEnabled: true,
    },
  },
  {
    id: 'brady',
    name: 'Symptomatic bradycardia',
    builtIn: true,
    body: {
      rhythm: 'sinus_brady', amplitude: 1, artifact: 'none',
      vitals: { hr: 38, spo2: 93, sys: 78, dia: 44, rr: 18, etco2: 34, temp: 36.4 },
      visibility: { ...ALL_VISIBLE, spo2: false, pleth: false, etco2: false, capno: false },
      shockPlan: { mode: 'stay', toRhythm: 'nsr', toHr: 80 },
      analysisOverride: 'auto', nibpCycleSec: 25, alarmsEnabled: true,
    },
  },
  {
    id: 'svt',
    name: 'Stable SVT',
    builtIn: true,
    body: {
      rhythm: 'svt', amplitude: 1, artifact: 'none',
      vitals: { hr: 196, spo2: 97, sys: 112, dia: 72, rr: 20, etco2: 33, temp: 36.9 },
      visibility: { ...ALL_VISIBLE },
      shockPlan: { mode: 'stay', toRhythm: 'nsr', toHr: 90 },
      analysisOverride: 'auto', nibpCycleSec: 25, alarmsEnabled: true,
    },
  },
  {
    id: 'afib-rvr',
    name: 'AFib with RVR, hypotensive',
    builtIn: true,
    body: {
      rhythm: 'afib', amplitude: 1, artifact: 'none',
      vitals: { hr: 148, spo2: 94, sys: 86, dia: 52, rr: 22, etco2: 32, temp: 37.1 },
      visibility: { ...ALL_VISIBLE },
      shockPlan: { mode: 'stay', toRhythm: 'nsr', toHr: 90 },
      analysisOverride: 'auto', nibpCycleSec: 25, alarmsEnabled: true,
    },
  },
  {
    id: 'asystole',
    name: 'Asystole (CPR in progress)',
    builtIn: true,
    body: {
      rhythm: 'asystole', amplitude: 1, artifact: 'cpr',
      vitals: { hr: 0, spo2: 60, sys: 0, dia: 0, rr: 10, etco2: 12, temp: 35.9 },
      visibility: { ...NONE_VISIBLE, ecg: true, etco2: true, capno: true, rr: true },
      shockPlan: { mode: 'stay', toRhythm: 'nsr', toHr: 80 },
      analysisOverride: 'auto', nibpCycleSec: 25, alarmsEnabled: true,
    },
  },
  {
    id: 'pea',
    name: 'PEA',
    builtIn: true,
    body: {
      rhythm: 'pea', amplitude: 0.8, artifact: 'none',
      vitals: { hr: 54, spo2: 65, sys: 0, dia: 0, rr: 0, etco2: 15, temp: 36.0 },
      visibility: { ...NONE_VISIBLE, ecg: true, hr: true },
      shockPlan: { mode: 'stay', toRhythm: 'nsr', toHr: 80 },
      analysisOverride: 'auto', nibpCycleSec: 25, alarmsEnabled: true,
    },
  },
];

const KEY = 'paramonitor:presets';

export function loadUserPresets(): Preset[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Preset[];
  } catch {
    return [];
  }
}

export function saveUserPresets(list: Preset[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function presetFromScenario(name: string, s: Scenario): Preset {
  return {
    id: `u-${Date.now().toString(36)}`,
    name,
    body: {
      rhythm: s.rhythm,
      amplitude: s.amplitude,
      artifact: s.artifact,
      vitals: { ...s.vitals },
      visibility: { ...s.visibility },
      shockPlan: { ...s.shockPlan },
      analysisOverride: s.analysisOverride,
      nibpCycleSec: s.nibpCycleSec,
      alarmsEnabled: s.alarmsEnabled,
    },
  };
}
