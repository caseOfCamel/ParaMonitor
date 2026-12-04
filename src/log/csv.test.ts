import { describe, expect, it } from 'vitest';
import { eventsToCsv, fmtElapsed, timeToFirstShock } from './csv';
import type { LogEvent } from '../shared/types';

const ev = (at: number, type: LogEvent['type'], detail = '', extra: Partial<LogEvent> = {}): LogEvent => ({
  at, uid: 'u', who: 'Sam', role: 'user', type, detail, ...extra,
});

describe('event log', () => {
  const events = [
    ev(1000, 'analyze', 'Analyze pressed'),
    ev(65_000, 'shock', 'Shock 1 delivered at 200 J', { energy: 200, rhythm: 'vf_coarse' }),
    ev(185_000, 'shock', 'Shock 2, "quoted"', { energy: 300 }),
  ];

  it('computes time to first shock', () => {
    expect(timeToFirstShock(events, 0)).toBe(65_000);
    expect(timeToFirstShock([], 0)).toBeNull();
  });

  it('formats elapsed time as mm:ss', () => {
    expect(fmtElapsed(65_000)).toBe('01:05');
  });

  it('exports CSV with escaping and a summary', () => {
    const csv = eventsToCsv(events, 0);
    const lines = csv.split('\n');
    expect(lines[0]).toBe('timestamp_iso,elapsed,who,role,type,detail,energy_j,rhythm');
    expect(lines[2]).toContain('01:05,Sam,user,shock,Shock 1 delivered at 200 J,200,Coarse VF');
    expect(csv).toContain('"Shock 2, ""quoted"""');
    expect(csv).toContain('summary,time_to_first_shock,01:05');
    expect(csv).toContain('summary,total_shocks,2');
  });
});

describe('event times follow the scenario clock', () => {
  it('uses the clock stamped on each event, not time since start', () => {
    // clock paused for a minute between these two: wall time 125 s apart, clock 65 s apart
    const events = [ev(10_000, 'analyze', 'Analyze pressed', { clock: 5_000 }), ev(135_000, 'shock', 'Shock 1', { clock: 70_000 })];
    expect(timeToFirstShock(events, 999_999, 0)).toBe(70_000);
    expect(eventsToCsv(events, 999_999)).toContain('01:10,Sam,user,shock');
    expect(eventsToCsv(events, 999_999)).toContain('00:05,Sam,user,analyze');
  });
  it('counts only shocks since the last Reset', () => {
    const events = [ev(1_000, 'shock', 'old run', { clock: 30_000 }), ev(50_000, 'shock', 'new run', { clock: 20_000 })];
    expect(timeToFirstShock(events, 0, 40_000)).toBe(20_000);
  });
});
