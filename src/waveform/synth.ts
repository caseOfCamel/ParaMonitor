import { rhythmInfo } from '../shared/rhythms';
import type { Artifact, CapnoShape, RhythmId } from '../shared/types';

/**
 * Generates ECG (mV), pleth (0..~1.3) and capnography (mmHg) for one simulated patient.
 * Samples must be requested in non-decreasing time order (seconds).
 * ECG and pleth share one beat schedule, so each pulse follows its QRS.
 */

export interface SynthParams {
  rhythm: RhythmId;
  hr: number;
  amplitude: number;
  artifact: Artifact;
  rr: number;
  etco2: number;
  spo2: number;
  capnoShape?: CapnoShape;
  /** Whether there is a pulse to draw on the pleth; defaults to the rhythm's own. */
  pulse?: boolean;
}

export interface Sample {
  ecg: number;
  pleth: number;
  capno: number;
}

type BeatKind = 'sinus' | 'narrow' | 'vt' | 'pea';
interface Beat {
  t: number;
  kind: BeatKind;
  rr: number;
}

const TWO_PI = Math.PI * 2;
const g = (x: number, mu: number, sigma: number, a: number) => a * Math.exp(-((x - mu) ** 2) / (2 * sigma * sigma));

function beatKind(r: RhythmId): BeatKind | null {
  switch (r) {
    case 'nsr':
    case 'sinus_brady':
    case 'sinus_tachy':
      return 'sinus';
    case 'afib':
    case 'aflutter':
    case 'svt':
      return 'narrow';
    case 'vt_pulse':
    case 'vt_pulseless':
      return 'vt';
    case 'pea':
      return 'pea';
    default:
      return null;
  }
}

/** ECG value of one complex, `dt` seconds after its R peak. */
export function complexAt(kind: BeatKind, dt: number, rr: number): number {
  if (dt < -0.3 || dt > 0.7) return 0;
  const qt = 0.4 * Math.sqrt(Math.max(0.25, rr));
  const tPeak = Math.max(0.14, qt - 0.1);
  switch (kind) {
    case 'sinus':
      return (
        g(dt, -0.16, 0.022, 0.12) + // P
        g(dt, -0.028, 0.008, -0.1) + // Q
        g(dt, 0, 0.011, 1.15) + // R
        g(dt, 0.03, 0.01, -0.28) + // S
        g(dt, tPeak, 0.045, 0.28) // T
      );
    case 'narrow':
      return g(dt, -0.028, 0.008, -0.08) + g(dt, 0, 0.011, 1.1) + g(dt, 0.03, 0.01, -0.25) + g(dt, tPeak, 0.042, 0.24);
    case 'pea':
      return g(dt, -0.18, 0.03, 0.08) + g(dt, 0, 0.022, 0.75) + g(dt, 0.05, 0.02, -0.22) + g(dt, tPeak + 0.04, 0.06, 0.18);
    case 'vt':
      return g(dt, 0, 0.045, 1.25) + g(dt, 0.13, 0.055, -0.75);
  }
}

/** Pleth pulse shape, `dt` seconds after the pulse foot. */
/**
 * One pulse of the SpO2 plethysmogram, `dt` seconds after the pulse arrives.
 * Real pleth waves are broad: a quick upstroke, a rounded peak, then a slow fall with a
 * dicrotic notch, filling most of the beat. `rr` (s between beats) narrows it at fast rates.
 */
export function plethAt(dt: number, rr = 0.8): number {
  const k = Math.min(1, Math.max(0.45, rr / 0.8));
  if (dt < 0 || dt > 1.3 * k) return 0;
  const peak = 0.17 * k;
  const systolic = dt < peak ? Math.exp(-((dt - peak) ** 2) / (2 * (0.065 * k) ** 2)) : Math.exp(-((dt - peak) ** 2) / (2 * (0.2 * k) ** 2));
  const dicrotic = g(dt, 0.42 * k, 0.085 * k, 0.22);
  const notch = g(dt, 0.34 * k, 0.03 * k, 0.07);
  return systolic + dicrotic - notch;
}

export class PatientSynth {
  params: SynthParams;
  private beats: Beat[] = [];
  private lastBeat = -Infinity;
  private pendingBeats: Beat[] = [];
  private lastT = 0;
  private breathPhase = 0;
  private cprPhase = 0;
  private pulsePhase = 0;
  private motionSeed = Math.random() * 1000;
  private shockAt = -Infinity;

  constructor(params: SynthParams) {
    this.params = params;
  }

  setParams(p: SynthParams) {
    const rhythmChanged = p.rhythm !== this.params.rhythm;
    this.params = p;
    if (rhythmChanged) {
      // Drop beats not yet drawn so the new rhythm starts promptly.
      this.beats = this.beats.filter((b) => b.t <= this.lastT);
      this.pendingBeats = this.pendingBeats.filter((b) => b.t <= this.lastT);
    }
  }

  private interval(): number {
    const { rhythm, hr } = this.params;
    const rate = Math.max(8, hr || rhythmInfo(rhythm).defaultHr || 60);
    const base = 60 / rate;
    switch (rhythm) {
      case 'afib':
        return base * (0.6 + Math.random() * 0.8);
      case 'nsr':
      case 'sinus_brady':
      case 'sinus_tachy':
      case 'pea':
        return base * (1 + (Math.random() - 0.5) * 0.04);
      default:
        return base;
    }
  }

  private schedule(until: number) {
    const kind = beatKind(this.params.rhythm);
    if (!kind) return;
    let last = this.beats.length ? this.beats[this.beats.length - 1].t : this.lastBeat;
    while (true) {
      const rr = this.interval();
      let next = last + rr;
      if (next < this.lastT + 0.05) next = this.lastT + 0.05 + Math.random() * 0.1;
      if (next > until) break;
      const b = { t: next, kind, rr };
      this.beats.push(b);
      this.pendingBeats.push(b);
      last = next;
    }
  }

  /** Adds the large post-shock deflection that settles back to baseline. */
  markShock() {
    this.shockAt = this.lastT;
  }

  /** Beats (R-peaks) whose time has passed since the last call. Used for the QRS beep. */
  takeBeats(now: number): Beat[] {
    const due = this.pendingBeats.filter((b) => b.t <= now);
    this.pendingBeats = this.pendingBeats.filter((b) => b.t > now);
    return due;
  }

  sample(t: number): Sample {
    const dtStep = Math.max(0, Math.min(0.1, t - this.lastT));
    this.lastT = t;
    this.schedule(t + 0.8);
    // forget old beats
    while (this.beats.length && this.beats[0].t < t - 1.5) {
      this.lastBeat = this.beats[0].t;
      this.beats.shift();
    }

    const p = this.params;
    const info = rhythmInfo(p.rhythm);
    const pulse = p.pulse ?? info.hasPulse;
    let ecg = 0;
    let pleth = 0;
    for (const b of this.beats) {
      ecg += complexAt(b.kind, t - b.t, b.rr);
      if (pulse) pleth += plethAt(t - b.t - 0.2, b.rr);
    }
    // a pulse the instructor set on a rhythm with no QRS complexes to time it from (e.g. VF)
    if (pulse && !beatKind(p.rhythm) && p.hr >= 1) {
      const rr = 60 / p.hr;
      this.pulsePhase = (this.pulsePhase + dtStep) % rr;
      pleth += plethAt(this.pulsePhase, rr);
    }
    ecg += this.baseline(t);
    ecg *= p.amplitude;

    // artifacts
    if (p.artifact === 'cpr') {
      this.cprPhase += dtStep * (110 / 60);
      const ph = this.cprPhase % 1;
      const comp = ph < 0.5 ? Math.sin(ph * TWO_PI) : 0;
      ecg += comp * 1.1 - 0.2;
      pleth += comp * 0.35; // compressions generate a small pleth signal
    } else if (p.artifact === 'motion') {
      const s = this.motionSeed;
      ecg += 0.45 * Math.sin(t * 2.1 + s) * Math.sin(t * 0.7 + s * 2) + 0.25 * Math.sin(t * 6.3 + s * 3) * Math.sin(t * 0.37);
    }
    ecg += (Math.random() - 0.5) * 0.015;
    const sinceShock = t - this.shockAt;
    if (sinceShock >= 0 && sinceShock < 1.5) {
      ecg += sinceShock < 0.04 ? 3 : 1.6 * Math.exp(-(sinceShock - 0.04) / 0.25) - 0.4 * Math.exp(-sinceShock / 0.6);
    }

    // capnography
    let capno = 0;
    if (p.rr > 0) {
      this.breathPhase = (this.breathPhase + dtStep * (p.rr / 60)) % 1;
      capno = capnoAt(this.breathPhase, p.etco2, p.capnoShape);
    }
    if (p.artifact === 'cpr') capno += Math.sin(this.cprPhase * TWO_PI) * 1.5 * (capno > 2 ? 1 : 0);

    return { ecg, pleth, capno };
  }

  private baseline(t: number): number {
    const r = this.params.rhythm;
    const wander = 0.03 * Math.sin(t * TWO_PI * 0.23);
    switch (r) {
      case 'vf_coarse':
      case 'vf_fine': {
        const amp = r === 'vf_coarse' ? 0.65 : 0.17;
        const env = 0.65 + 0.35 * Math.sin(t * TWO_PI * 0.27);
        const v =
          Math.sin(t * TWO_PI * 4.3 + 0.9 * Math.sin(t * 0.9)) +
          0.7 * Math.sin(t * TWO_PI * 5.9 + 1.3 * Math.sin(t * 0.55 + 1)) +
          0.45 * Math.sin(t * TWO_PI * 3.1 + 2.1);
        return wander + amp * env * v * 0.55;
      }
      case 'afib':
        return wander + 0.045 * (Math.sin(t * TWO_PI * 5.7) + 0.8 * Math.sin(t * TWO_PI * 7.4 + 1.1) + 0.5 * Math.sin(t * TWO_PI * 9.1 + 2));
      case 'aflutter': {
        const ph = (t * 5) % 1; // 300 / min flutter waves, inverted sawtooth in lead II
        return wander - 0.22 * (ph < 0.8 ? ph / 0.8 : (1 - ph) / 0.2) + 0.1;
      }
      case 'asystole':
        return wander * 0.6;
      default:
        return wander;
    }
  }
}

/**
 * Capnogram for one breath cycle (phase 0..1). Expiration first, then inspiration.
 * 'normal': fast upstroke and a flat plateau. 'bronchospasm': slow, curved upstroke with no plateau
 * (the "shark fin" of asthma / COPD), still reaching EtCO2 at end-expiration.
 */
export function capnoAt(phase: number, etco2: number, shape: CapnoShape = 'normal'): number {
  const expEnd = 0.55;
  if (shape === 'bronchospasm') {
    if (phase < expEnd) {
      const x = phase / expEnd;
      return etco2 * ((1 - Math.exp(-3.2 * x)) / (1 - Math.exp(-3.2)));
    }
    if (phase < expEnd + 0.05) return etco2 * (1 - smoothstep((phase - expEnd) / 0.05));
    return 0;
  }
  if (phase < 0.06) return etco2 * 0.9 * smoothstep(phase / 0.06);
  if (phase < expEnd) return etco2 * (0.9 + 0.1 * ((phase - 0.06) / (expEnd - 0.06)));
  if (phase < expEnd + 0.05) return etco2 * (1 - smoothstep((phase - expEnd) / 0.05));
  return 0;
}

const smoothstep = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};
