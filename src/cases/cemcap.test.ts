import { describe, expect, it } from 'vitest';
import { fictionalLegBleed } from './fixtures/fictionalLegBleed';
import { buildDebrief, cemcapResult, runTimes } from './debrief';
import type { RunEvent } from './types';
import { buildCsv, buildReport, timesText } from '../solo/report';

const run = (cemcapSec: number | null): RunEvent[] => [
  { t: 0, kind: 'arrive', cemcapSec },
  { t: 10, kind: 'do', id: 'direct_pressure' },
  { t: 487, kind: 'end' },
];

describe('CEMCAP and the two clocks', () => {
  it('is a hit when it was started before arriving', () => {
    expect(cemcapResult(run(65))).toEqual([expect.objectContaining({ id: 'cemcap', status: 'hit', detail: '1:05 before arriving' })]);
  });
  it('is a miss when they arrived without it (both clocks still start)', () => {
    expect(cemcapResult(run(null))).toEqual([expect.objectContaining({ id: 'cemcap', status: 'missed', critical: false })]);
    expect(runTimes(run(null))).toEqual({ cemcapSec: null, sceneSec: 487, totalSec: 487 });
  });
  it('adds nothing for runs without an arrival (case self-tests)', () => {
    expect(cemcapResult([{ t: 5, kind: 'end' }])).toEqual([]);
    expect(timesText([{ t: 5, kind: 'end' }])).toBeNull();
  });
  it('shows total and on-scene times in the debrief, PDF and CSV', () => {
    expect(runTimes(run(65))).toEqual({ cemcapSec: 65, sceneSec: 487, totalSec: 552 });
    expect(timesText(run(65))).toBe('Total 9:12 (CEMCAP 1:05, on scene 8:07)');
    const d = buildDebrief(fictionalLegBleed, run(null));
    expect(d.targets.find((t) => t.id === 'cemcap')?.status).toBe('missed');
    const input = { file: fictionalLegBleed, variation: null, hints: false, events: run(65), debrief: buildDebrief(fictionalLegBleed, run(65)), student: '', date: new Date(2026, 11, 5), appVersion: 'v2.1' };
    expect(buildReport(input).meta).toContain('Time: Total 9:12 (CEMCAP 1:05, on scene 8:07)');
    expect(buildCsv(input)).toContain('times,,Run time,,"Total 9:12 (CEMCAP 1:05, on scene 8:07)"');
  });
});
