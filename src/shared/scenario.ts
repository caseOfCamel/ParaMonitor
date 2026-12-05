import { rhythmInfo } from './rhythms';
import type { AlarmKey, Conversion, RhythmId, Scenario, Visibility, Vitals } from './types';

export const DEFAULT_VITALS: Vitals = { hr: 78, spo2: 97, sys: 124, dia: 78, rr: 16, etco2: 38, temp: 36.8 };

export const ALL_VISIBLE: Visibility = {
  ecg: true, hr: true, spo2: true, pleth: true, nibp: true, rr: true, etco2: true, capno: true, temp: true, pads: true,
};

export const NONE_VISIBLE: Visibility = {
  ecg: false, hr: false, spo2: false, pleth: false, nibp: false, rr: false, etco2: false, capno: false, temp: false, pads: false,
};

export function defaultScenario(now: number): Scenario {
  return {
    skin: 'xseries',
    rhythm: 'nsr',
    rhythmSetAt: now,
    amplitude: 1,
    artifact: 'none',
    capnoShape: 'normal',
    vitals: { ...DEFAULT_VITALS },
    vitalsFrom: { ...DEFAULT_VITALS },
    trendStartAt: now,
    trendDurationMs: 0,
    // a new room starts with nothing attached: the instructor ticks each procedure as it's done
    visibility: { ...NONE_VISIBLE },
    shockPlan: { mode: 'stay', toRhythm: 'nsr', toHr: 84 },
    shockDecision: 'random',
    shockDecisionSetAt: now,
    nibpCycleSec: 25,
    alarmsEnabled: true,
    alarmLimits: {
      hr: { low: 50, high: 120 },
      spo2: { low: 90, high: 101 },
      sys: { low: 90, high: 180 },
      rr: { low: 8, high: 30 },
      etco2: { low: 30, high: 50 },
    },
    // the clock sits at 00:00 until the instructor presses Start
    startedAt: now,
    clockRunning: false,
    pausedAt: now,
    resetAt: 0,
  };
}

/** Fill any fields missing from older / partial snapshots so the UI never crashes. */
export function normalizeScenario(raw: Partial<Scenario> | null | undefined, now: number): Scenario {
  const d = defaultScenario(now);
  if (!raw) return d;
  const { analysisOverride: _legacy, ...rest } = raw as Partial<Scenario> & { analysisOverride?: unknown };
  void _legacy;
  return {
    ...d,
    ...rest,
    capnoShape: rest.capnoShape === 'bronchospasm' ? 'bronchospasm' : 'normal',
    // the ECG artifact setting was removed; older rooms may still have one saved
    artifact: 'none',
    // rooms from before the Start/Pause clock had a clock that was always running
    clockRunning: rest.clockRunning ?? (rest.startedAt != null && rest.pausedAt == null),
    pausedAt: rest.pausedAt ?? rest.startedAt ?? d.pausedAt,
    resetAt: rest.resetAt ?? 0,
    shockDecision: rest.shockDecision === 'shock' || rest.shockDecision === 'noShock' || rest.shockDecision === 'follow' ? rest.shockDecision : 'random',
    vitals: { ...d.vitals, ...raw.vitals },
    vitalsFrom: { ...d.vitalsFrom, ...(raw.vitalsFrom ?? raw.vitals) },
    visibility: { ...d.visibility, ...raw.visibility },
    shockPlan: { ...d.shockPlan, ...raw.shockPlan },
    alarmLimits: { ...d.alarmLimits, ...raw.alarmLimits },
  };
}

/** The scenario clock sounds "Time's up" when it reaches this. */
export const TIME_LIMIT_MS = 12 * 60_000;
/** A device that only sees the clock well after 12:00 (joined or reloaded late) stays quiet. */
const TIME_UP_WINDOW_MS = 30_000;

/**
 * True when "Time's up" should sound now: the clock has just reached 12:00 and this run
 * (identified by `resetAt`, which Restart changes) hasn't sounded yet.
 */
export function timeUpDue(s: Pick<Scenario, 'startedAt' | 'clockRunning' | 'pausedAt' | 'resetAt'>, now: number, soundedFor: number | null): boolean {
  if (!s.clockRunning || soundedFor === s.resetAt) return false;
  const e = clockElapsed(s, now);
  return e >= TIME_LIMIT_MS && e < TIME_LIMIT_MS + TIME_UP_WINDOW_MS;
}

/** Milliseconds on the scenario clock at server time `now`. */
export function clockElapsed(s: Pick<Scenario, 'startedAt' | 'clockRunning' | 'pausedAt'>, now: number): number {
  return Math.max(0, (s.clockRunning ? now : s.pausedAt) - s.startedAt);
}

const lerp = (a: number, b: number, f: number) => a + (b - a) * f;

/** Linearly interpolate the vitals trend at server time `now`. */
export function interpolateVitals(s: Scenario, now: number): Vitals {
  const dur = s.trendDurationMs;
  const f = dur <= 0 ? 1 : Math.min(1, Math.max(0, (now - s.trendStartAt) / dur));
  const out = {} as Vitals;
  for (const k of Object.keys(s.vitals) as (keyof Vitals)[]) {
    out[k] = lerp(s.vitalsFrom[k] ?? s.vitals[k], s.vitals[k], f);
  }
  return out;
}

/** A conversion applies only if it happened after the Host last set the rhythm. */
export function conversionApplies(s: Scenario, c: Conversion | null): c is Conversion {
  return !!c && c.at > s.rhythmSetAt;
}

export interface EffectiveState {
  rhythm: RhythmId;
  vitals: Vitals;
  hasPulse: boolean;
  converted: boolean;
  /** The instructor applied vitals after choosing the rhythm (or preset), so their numbers win. */
  instructorVitals: boolean;
}

/** What the patient is "actually" doing right now, combining Host scenario, trend and shock conversion. */
export function effectiveState(s: Scenario, c: Conversion | null, now: number): EffectiveState {
  const vitals = interpolateVitals(s, now);
  let rhythm = s.rhythm;
  let converted = false;
  if (conversionApplies(s, c)) {
    rhythm = c.rhythm;
    converted = true;
    if (c.at > s.trendStartAt) vitals.hr = c.hr;
  }
  const info = rhythmInfo(rhythm);
  // A pulseless rhythm (e.g. the VSA preset) hides HR, SpO2 and BP. Once the instructor applies
  // vitals on top of it, their numbers win: a heart rate above 0 gives the patient a pulse.
  const instructorVitals = s.trendStartAt > s.rhythmSetAt;
  const hasPulse = info.hasPulse || (instructorVitals && vitals.hr >= 1);
  return { rhythm, vitals, hasPulse, converted, instructorVitals };
}

export type AlarmState = Partial<Record<AlarmKey, 'low' | 'high'>>;

/** Which visible parameters are outside their alarm limits. */
export function checkAlarms(s: Scenario, displayed: Partial<Record<AlarmKey, number | null>>): AlarmState {
  const out: AlarmState = {};
  if (!s.alarmsEnabled) return out;
  for (const k of Object.keys(s.alarmLimits) as AlarmKey[]) {
    const v = displayed[k];
    if (v == null || Number.isNaN(v)) continue;
    const lim = s.alarmLimits[k];
    if (v < lim.low) out[k] = 'low';
    else if (v > lim.high) out[k] = 'high';
  }
  return out;
}

export const meanArterial = (sys: number, dia: number) => Math.round(dia + (sys - dia) / 3);
