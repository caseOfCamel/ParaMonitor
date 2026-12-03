import { describe, expect, it } from 'vitest';
import { PatientSynth, capnoAt, plethAt, type SynthParams } from './synth';

const base: SynthParams = { rhythm: 'nsr', hr: 60, amplitude: 1, artifact: 'none', rr: 12, etco2: 38, spo2: 98 };

function countBeats(params: SynthParams, seconds: number) {
  const s = new PatientSynth(params);
  let n = 0;
  let maxPleth = 0;
  for (let t = 0; t <= seconds; t += 0.004) {
    const v = s.sample(t);
    maxPleth = Math.max(maxPleth, v.pleth);
    n += s.takeBeats(t).length;
  }
  return { n, maxPleth };
}

describe('PatientSynth', () => {
  it('produces about HR beats per minute', () => {
    expect(countBeats({ ...base, hr: 60 }, 60).n).toBeGreaterThanOrEqual(58);
    expect(countBeats({ ...base, hr: 60 }, 60).n).toBeLessThanOrEqual(62);
    expect(countBeats({ ...base, rhythm: 'vt_pulse', hr: 180 }, 20).n).toBeGreaterThanOrEqual(58);
  });

  it('VF and asystole have no countable beats and no pleth', () => {
    for (const rhythm of ['vf_coarse', 'vf_fine', 'asystole'] as const) {
      const r = countBeats({ ...base, rhythm }, 10);
      expect(r.n).toBe(0);
      expect(r.maxPleth).toBe(0);
    }
  });

  it('PEA has beats but no pulse', () => {
    const r = countBeats({ ...base, rhythm: 'pea', hr: 50 }, 12);
    expect(r.n).toBeGreaterThan(5);
    expect(r.maxPleth).toBe(0);
  });

  it('capnogram plateaus at EtCO2 and returns to 0 on inspiration', () => {
    expect(capnoAt(0.5, 40)).toBeGreaterThan(38);
    expect(capnoAt(0.54, 40)).toBeLessThanOrEqual(40);
    expect(capnoAt(0.8, 40)).toBe(0);
  });

  it('draws a shark fin for bronchospasm: slow rise, no plateau, peak at end-expiration', () => {
    // a normal capnogram is already near its plateau early in expiration; a shark fin is still climbing
    expect(capnoAt(0.15, 40)).toBeGreaterThan(35);
    expect(capnoAt(0.15, 40, 'bronchospasm')).toBeLessThan(28);
    expect(capnoAt(0.3, 40, 'bronchospasm')).toBeGreaterThan(capnoAt(0.15, 40, 'bronchospasm'));
    expect(capnoAt(0.549, 40, 'bronchospasm')).toBeGreaterThan(39.5);
    expect(capnoAt(0.8, 40, 'bronchospasm')).toBe(0);
  });

  it('draws a broad pleth pulse: rounded peak, slow fall, gone before the next beat', () => {
    expect(plethAt(0.17)).toBeGreaterThan(0.95); // peak
    expect(plethAt(0.05)).toBeLessThan(0.3); // still rising
    expect(plethAt(0.4)).toBeGreaterThan(0.5); // broad: still high well after the peak
    expect(plethAt(0.75)).toBeLessThan(0.1); // back near baseline by the next beat at 75 bpm
    // fast rates squeeze the pulse so beats don't pile up
    expect(plethAt(0.35, 0.4)).toBeLessThan(plethAt(0.35, 0.8));
  });
});
