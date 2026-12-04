import { describe, expect, it } from 'vitest';
import { TIME_LIMIT_MS, checkAlarms, clockElapsed, timeUpDue, defaultScenario, effectiveState, interpolateVitals, normalizeScenario } from './scenario';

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

describe('scenario clock', () => {
  it('a new room has the clock stopped at 00:00', () => {
    const s = defaultScenario(1000);
    expect(s.clockRunning).toBe(false);
    expect(clockElapsed(s, 61_000)).toBe(0);
  });

  it('runs from Start, holds while paused, and carries on after resuming', () => {
    const running = { startedAt: 10_000, clockRunning: true, pausedAt: 10_000 };
    expect(clockElapsed(running, 40_000)).toBe(30_000);
    const paused = { ...running, clockRunning: false, pausedAt: 40_000 };
    expect(clockElapsed(paused, 100_000)).toBe(30_000);
    // resume at t=100 s the way the host panel does: shift the start by the paused time
    const resumed = { ...paused, clockRunning: true, startedAt: 100_000 - (paused.pausedAt - paused.startedAt) };
    expect(clockElapsed(resumed, 105_000)).toBe(35_000);
  });

  it('rooms saved before Start/Pause existed keep a running clock', () => {
    const s = normalizeScenario({ startedAt: 5000 }, 9000);
    expect(s.clockRunning).toBe(true);
    expect(clockElapsed(s, 9000)).toBe(4000);
  });
});

describe('vitals after a pulseless preset', () => {
  const vsa = { ...defaultScenario(0), rhythm: 'vf_coarse' as const, vitals: { hr: 0, spo2: 70, sys: 0, dia: 0, rr: 10, etco2: 15, temp: 36 }, rhythmSetAt: 1000, trendStartAt: 1000, trendDurationMs: 0 };

  it('a pulseless preset on its own has no pulse', () => {
    expect(effectiveState(vsa, null, 2000).hasPulse).toBe(false);
  });

  it('vitals the instructor applies afterwards win', () => {
    const applied = { ...vsa, vitals: { ...vsa.vitals, hr: 95, spo2: 94, sys: 110, dia: 70 }, vitalsFrom: vsa.vitals, trendStartAt: 5000 };
    const e = effectiveState(applied, null, 6000);
    expect(e.instructorVitals).toBe(true);
    expect(e.hasPulse).toBe(true);
    expect(e.vitals.hr).toBe(95);
  });

  it('applying vitals with a heart rate of 0 keeps the patient pulseless', () => {
    const applied = { ...vsa, vitals: { ...vsa.vitals, etco2: 20 }, vitalsFrom: vsa.vitals, trendStartAt: 5000 };
    expect(effectiveState(applied, null, 6000).hasPulse).toBe(false);
  });
});

describe("time's up at 12:00", () => {
  const run = { startedAt: 0, clockRunning: true, pausedAt: 0, resetAt: 0 };
  it('sounds once the running clock reaches 12:00', () => {
    expect(TIME_LIMIT_MS).toBe(720_000);
    expect(timeUpDue(run, 719_000, null)).toBe(false);
    expect(timeUpDue(run, 720_200, null)).toBe(true);
  });
  it('sounds only once per run, and again after Restart', () => {
    expect(timeUpDue(run, 721_000, 0)).toBe(false);
    const restarted = { ...run, startedAt: 800_000, pausedAt: 800_000, resetAt: 800_000 };
    expect(timeUpDue(restarted, 800_000 + 720_500, 0)).toBe(true);
  });
  it('stays quiet when paused, or when a device only sees the clock long after 12:00', () => {
    expect(timeUpDue({ ...run, clockRunning: false, pausedAt: 730_000 }, 900_000, null)).toBe(false);
    expect(timeUpDue(run, 15 * 60_000, null)).toBe(false);
  });
});
