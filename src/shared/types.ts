export type RhythmId =
  | 'nsr'
  | 'sinus_brady'
  | 'sinus_tachy'
  | 'afib'
  | 'aflutter'
  | 'svt'
  | 'vt_pulse'
  | 'vt_pulseless'
  | 'vf_coarse'
  | 'vf_fine'
  | 'asystole'
  | 'pea';

export type SkinId = 'xseries' | 'lp15';
export type Artifact = 'none' | 'cpr' | 'motion';
/** How the next Analyze is decided. 'shock' / 'noShock' apply to the next analysis only. */
/** 'follow': the AED advises what a real one would for the rhythm on screen (used by lab scenarios). */
export type ShockDecision = 'random' | 'shock' | 'noShock' | 'follow';

export interface Vitals {
  hr: number;
  spo2: number;
  sys: number;
  dia: number;
  rr: number;
  etco2: number;
  temp: number;
}

export type VitalKey = keyof Vitals;

/** Everything the Host can hide or reveal on the learner's monitor. */
/** 'pads' is not a reading: it means the instructor confirmed defib pads are on the patient. */
export type VisibilityKey = 'ecg' | 'hr' | 'spo2' | 'pleth' | 'nibp' | 'rr' | 'etco2' | 'capno' | 'temp' | 'pads';
export type Visibility = Record<VisibilityKey, boolean>;

export type AlarmKey = 'hr' | 'spo2' | 'sys' | 'rr' | 'etco2';
export interface AlarmLimit {
  low: number;
  high: number;
}
export type AlarmLimits = Record<AlarmKey, AlarmLimit>;

export interface ShockPlan {
  mode: 'stay' | 'convert';
  toRhythm: RhythmId;
  /** Heart rate after conversion. */
  toHr: number;
}

/** The Host-owned scenario. Synced to every learner device. */
/** Capnography waveform shape: square-topped normal, or the sloped "shark fin" of bronchospasm (asthma, COPD). */
export type CapnoShape = 'normal' | 'bronchospasm';

export interface Scenario {
  skin: SkinId;
  rhythm: RhythmId;
  rhythmSetAt: number;
  amplitude: number;
  artifact: Artifact;
  capnoShape: CapnoShape;
  vitals: Vitals;
  vitalsFrom: Vitals;
  trendStartAt: number;
  trendDurationMs: number;
  visibility: Visibility;
  shockPlan: ShockPlan;
  shockDecision: ShockDecision;
  /** When the instructor last picked the decision; a one-off pick resets after the next analysis. */
  shockDecisionSetAt: number;
  nibpCycleSec: number;
  alarmsEnabled: boolean;
  alarmLimits: AlarmLimits;
  /** Scenario clock: elapsed = (clockRunning ? now : pausedAt) - startedAt. */
  startedAt: number;
  /** The scenario clock only runs once the instructor presses Start. */
  clockRunning: boolean;
  /** When the clock was paused (meaningful while it is not running). */
  pausedAt: number;
  /** When the instructor last pressed Restart; learner monitors turn off when it changes. */
  resetAt: number;
}

/** Written by a learner device when a shock converts the rhythm. */
export interface Conversion {
  rhythm: RhythmId;
  hr: number;
  at: number;
  byUid: string;
}

export interface RoomMeta {
  hostUid: string;
  createdAt: number;
  title: string;
}

export interface Member {
  name: string;
  joinedAt: number;
  online: boolean;
  lastSeen: number;
}

export type EventType =
  | 'join'
  | 'leave'
  | 'scenario'
  | 'rhythm'
  | 'vitals'
  | 'visibility'
  | 'analyze'
  | 'analysis'
  | 'charge'
  | 'charged'
  | 'shock'
  | 'disarm'
  | 'energy'
  | 'mode'
  | 'pads'
  | 'nibp'
  | 'conversion'
  | 'button'
  | 'power'
  | 'cpr';

export interface LogEvent {
  at: number;
  uid: string;
  who: string;
  role: 'host' | 'user';
  type: EventType;
  detail: string;
  energy?: number;
  rhythm?: RhythmId;
  /** Scenario clock (ms) when it happened, so the log matches the clock even across pauses. */
  clock?: number;
}

export interface RoomSnapshot {
  meta: RoomMeta | null;
  scenario: Scenario | null;
  conversion: Conversion | null;
}
