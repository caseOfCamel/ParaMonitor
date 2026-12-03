import { describe, expect, it } from 'vitest';
import { analyzeRhythm, chargeTimeMs } from './analysis';
import { RHYTHM_LIST } from '../shared/rhythms';
import type { RhythmId } from '../shared/types';

describe('rhythm → analysis', () => {
  const shockable: RhythmId[] = ['vf_coarse', 'vf_fine', 'vt_pulseless', 'vt_pulse'];

  it.each(RHYTHM_LIST.map((r) => r.id))('%s gives the expected advisory', (id) => {
    expect(analyzeRhythm(id)).toBe(shockable.includes(id) ? 'shock' : 'noShock');
  });

  it('asystole and PEA are never shockable on auto', () => {
    expect(analyzeRhythm('asystole')).toBe('noShock');
    expect(analyzeRhythm('pea')).toBe('noShock');
  });

  it('host override forces the result', () => {
    expect(analyzeRhythm('nsr', 'shock')).toBe('shock');
    expect(analyzeRhythm('vf_coarse', 'noShock')).toBe('noShock');
  });

  it('artifact during analysis reports motion, even with an override', () => {
    expect(analyzeRhythm('vf_coarse', 'auto', 'cpr')).toBe('motion');
    expect(analyzeRhythm('vf_coarse', 'shock', 'motion')).toBe('motion');
  });

  it('charge time rises with energy and stays realistic', () => {
    expect(chargeTimeMs(50)).toBeLessThan(chargeTimeMs(360));
    expect(chargeTimeMs(360)).toBeLessThanOrEqual(8000);
    expect(chargeTimeMs(1)).toBeGreaterThanOrEqual(3000);
  });
});
