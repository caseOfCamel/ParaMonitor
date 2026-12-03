import type { Scenario } from '../shared/types';

/**
 * The parts of a scenario a preset stores (no timestamps).
 * `visibility` is optional: built-in presets leave "Procedures completed" alone, so learners
 * still have to attach each sensor when the instructor switches scenarios.
 */
export type PresetBody = Pick<
  Scenario,
  'rhythm' | 'amplitude' | 'artifact' | 'capnoShape' | 'vitals' | 'shockPlan' | 'shockDecision' | 'nibpCycleSec' | 'alarmsEnabled'
> & { visibility?: Scenario['visibility'] };

export interface Preset {
  id: string;
  name: string;
  builtIn?: boolean;
  /** One line for the instructor: what the numbers represent. */
  note?: string;
  body: PresetBody;
}

const base = {
  amplitude: 1,
  artifact: 'none',
  capnoShape: 'normal',
  shockPlan: { mode: 'stay', toRhythm: 'nsr', toHr: 90 },
  shockDecision: 'random',
  nibpCycleSec: 25,
  alarmsEnabled: true,
} as const satisfies Partial<PresetBody>;

/** Adult presets for paramedic training. Values are typical, not the only "right" numbers. */
export const BUILT_IN_PRESETS: Preset[] = [
  {
    id: 'healthy',
    name: 'Healthy individual',
    builtIn: true,
    note: 'Normal adult at rest.',
    body: { ...base, rhythm: 'nsr', vitals: { hr: 76, spo2: 98, sys: 122, dia: 78, rr: 14, etco2: 38, temp: 36.8 } },
  },
  {
    id: 'vsa',
    name: 'VSA',
    builtIn: true,
    note: 'Coarse VF, no pulse or BP. RR/EtCO2 reflect BVM at 10/min with good CPR. Stays in VF after shocks until you change it (or set "Convert").',
    body: { ...base, rhythm: 'vf_coarse', vitals: { hr: 0, spo2: 70, sys: 0, dia: 0, rr: 10, etco2: 15, temp: 36.0 } },
  },
  {
    id: 'asthma-moderate',
    name: 'Moderate asthma exacerbation',
    builtIn: true,
    note: 'Tachypneic, mild hypoxia, EtCO2 low-normal from fast breathing; shark-fin capnography.',
    body: {
      ...base,
      rhythm: 'sinus_tachy',
      capnoShape: 'bronchospasm',
      vitals: { hr: 112, spo2: 93, sys: 136, dia: 84, rr: 26, etco2: 33, temp: 36.9 },
    },
  },
  {
    id: 'asthma-status',
    name: 'Status asthmaticus',
    builtIn: true,
    note: 'Severe hypoxia and rising EtCO2 (CO2 retention, patient tiring); pronounced shark fin.',
    body: {
      ...base,
      rhythm: 'sinus_tachy',
      capnoShape: 'bronchospasm',
      vitals: { hr: 138, spo2: 85, sys: 148, dia: 92, rr: 34, etco2: 56, temp: 37.0 },
    },
  },
  {
    id: 'copd-cpap',
    name: 'COPD (in need of CPAP)',
    builtIn: true,
    note: 'Acute exacerbation: hypoxic, hypercapnic, hypertensive and working hard to breathe; shark fin.',
    body: {
      ...base,
      rhythm: 'sinus_tachy',
      capnoShape: 'bronchospasm',
      vitals: { hr: 108, spo2: 84, sys: 158, dia: 94, rr: 30, etco2: 58, temp: 37.2 },
    },
  },
  {
    id: 'pneumonia',
    name: 'Pneumonia',
    builtIn: true,
    note: 'Febrile, tachycardic and hypoxic, soft BP (early sepsis).',
    body: { ...base, rhythm: 'sinus_tachy', vitals: { hr: 114, spo2: 89, sys: 104, dia: 62, rr: 28, etco2: 32, temp: 39.1 } },
  },
  {
    id: 'anxiety',
    name: 'Severely anxious patient',
    builtIn: true,
    note: 'Hyperventilating: high RR, low EtCO2, normal SpO2, raised HR and BP.',
    body: { ...base, rhythm: 'sinus_tachy', vitals: { hr: 122, spo2: 99, sys: 146, dia: 90, rr: 32, etco2: 24, temp: 36.9 } },
  },
  {
    id: 'bleed-compensated',
    name: 'Major bleed - Compensated shock',
    builtIn: true,
    note: 'Tachycardic with a normal systolic but narrow pulse pressure; mildly raised RR.',
    body: { ...base, rhythm: 'sinus_tachy', vitals: { hr: 118, spo2: 96, sys: 108, dia: 86, rr: 24, etco2: 31, temp: 36.2 } },
  },
  {
    id: 'bleed-decompensated',
    name: 'Major bleed - Decompensated shock',
    builtIn: true,
    note: 'Hypotensive, marked tachycardia and tachypnea, low EtCO2 from poor perfusion, cooling.',
    body: { ...base, rhythm: 'sinus_tachy', vitals: { hr: 142, spo2: 91, sys: 72, dia: 46, rr: 34, etco2: 22, temp: 35.5 } },
  },
];

const KEY = 'paramonitor:presets';

export function loadUserPresets(): Preset[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Preset[];
    // Presets saved before capnography shapes existed default to a normal waveform.
    return list.map((p) => ({ ...p, body: { ...p.body, capnoShape: p.body.capnoShape ?? 'normal' } }));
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
      capnoShape: s.capnoShape,
      vitals: { ...s.vitals },
      visibility: { ...s.visibility },
      shockPlan: { ...s.shockPlan },
      shockDecision: 'random',
      nibpCycleSec: s.nibpCycleSec,
      alarmsEnabled: s.alarmsEnabled,
    },
  };
}
