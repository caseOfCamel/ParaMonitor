import { describe, expect, it } from 'vitest';
import { checkAlarms, defaultScenario, effectiveState, interpolateVitals, normalizeScenario } from './scenario';

describe('scenario helpers', () => {
  it('interpolates a vitals trend linearly', () => {
    const s = defaultScenario(0);
    s.vitalsFrom = { ...s.vitals, hr: 80 };
    s.vitals = { ...s.vitals, hr: 140 };
    s.trendStartAt = 1000;
    s.trendDurationMs = 10_000;
    expect(interpolateVitals(s, 0).hr).toBe(80);
    expect(interpolateVitals(s, 6000).hr).toBe(110);
    expect(interpolateVitals(s, 99_000).hr).toBe(140);
  });

  it('a duration of 0 jumps straight to the target', () => {
    const s = defaultScenario(0);
    s.vitalsFrom = { ...s.vitals, spo2: 80 };
    expect(interpolateVitals(s, 0).spo2).toBe(s.vitals.spo2);
  });

  it('a shock conversion applies only after the last Host rhythm change', () => {
    const s = defaultScenario(0);
    s.rhythm = 'vf_coarse';
    s.rhythmSetAt = 5000;
    const conv = { rhythm: 'nsr' as const, hr: 90, at: 6000, byUid: 'u1' };
    const e = effectiveState(s, conv, 7000);
    expect(e.rhythm).toBe('nsr');
    expect(e.vitals.hr).toBe(90);
    expect(e.hasPulse).toBe(true);

    s.rhythmSetAt = 8000; // Host picked a new rhythm afterwards
    expect(effectiveState(s, conv, 9000).rhythm).toBe('vf_coarse');
  });

  it('flags alarms outside the limits and ignores hidden (null) values', () => {
    const s = defaultScenario(0);
    expect(checkAlarms(s, { hr: 40, spo2: 85, sys: null })).toEqual({ hr: 'low', spo2: 'low' });
    s.alarmsEnabled = false;
    expect(checkAlarms(s, { hr: 40 })).toEqual({});
  });

  it('normalises partial snapshots', () => {
    const s = normalizeScenario({ rhythm: 'afib', visibility: { spo2: true } as never }, 0);
    expect(s.rhythm).toBe('afib');
    expect(s.visibility.spo2).toBe(true);
    expect(s.visibility.ecg).toBe(false); // missing keys fall back to the default: not attached
  });

  it('a new room starts with no procedures completed, pads included', () => {
    expect(Object.values(defaultScenario(0).visibility).every((v) => v === false)).toBe(true);
  });
});
