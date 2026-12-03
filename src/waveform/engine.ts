import { PatientSynth, type SynthParams } from './synth';

/**
 * Runs the synth at a fixed 250 Hz into ring buffers on one requestAnimationFrame loop,
 * and lets any number of sweep strips draw from those buffers at their own scale.
 */

export const SAMPLE_HZ = 250;
const BUF_SECONDS = 4;
const BUF = SAMPLE_HZ * BUF_SECONDS;

export type Channel = 'ecg' | 'pleth' | 'capno';

export interface StripDrawer {
  draw(engine: MonitorEngine, now: number): void;
}

export class MonitorEngine {
  readonly synth: PatientSynth;
  readonly buffers: Record<Channel, Float32Array> = {
    ecg: new Float32Array(BUF),
    pleth: new Float32Array(BUF),
    capno: new Float32Array(BUF),
  };
  /** Index (absolute sample count) of the next sample to compute. */
  head = 0;
  private t0 = performance.now() / 1000;
  private raf = 0;
  private strips = new Set<StripDrawer>();
  onBeat: ((t: number) => void) | null = null;

  constructor(params: SynthParams) {
    this.synth = new PatientSynth(params);
  }

  /** Engine time in seconds. */
  now(): number {
    return performance.now() / 1000 - this.t0;
  }

  sampleTime(index: number): number {
    return index / SAMPLE_HZ;
  }

  value(ch: Channel, index: number): number {
    return this.buffers[ch][((index % BUF) + BUF) % BUF];
  }

  /** Oldest sample index still in the buffer. */
  oldest(): number {
    return Math.max(0, this.head - BUF + 1);
  }

  register(s: StripDrawer) {
    this.strips.add(s);
    return () => this.strips.delete(s);
  }

  start() {
    const tick = () => {
      const now = this.now();
      const target = Math.floor(now * SAMPLE_HZ);
      // after a backgrounded tab, skip ahead rather than computing minutes of samples
      if (target - this.head > BUF) this.head = target - BUF;
      while (this.head <= target) {
        const t = this.head / SAMPLE_HZ;
        const s = this.synth.sample(t);
        const i = this.head % BUF;
        this.buffers.ecg[i] = s.ecg;
        this.buffers.pleth[i] = s.pleth;
        this.buffers.capno[i] = s.capno;
        this.head++;
      }
      const beats = this.synth.takeBeats(now);
      if (beats.length && this.onBeat) this.onBeat(now);
      for (const s of this.strips) s.draw(this, now);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop() {
    cancelAnimationFrame(this.raf);
  }
}
