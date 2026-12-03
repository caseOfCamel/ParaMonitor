import { describe, expect, it } from 'vitest';
import { analyzeDecision, chargeTimeMs, rhythmAdvisory } from './analysis';

describe('analysis decision', () => {
  it('random is a coin flip', () => {
    expect(analyzeDecision('random', 'none', () => 0.1)).toBe('shock');
    expect(analyzeDecision('random', 'none', () => 0.9)).toBe('noShock');
    let shocks = 0;
    for (let i = 0; i < 2000; i++) if (analyzeDecision('random') === 'shock') shocks++;
    expect(shocks).toBeGreaterThan(850);
    expect(shocks).toBeLessThan(1150);
  });

  it('instructor pick for the next analysis wins', () => {
    expect(analyzeDecision('shock', 'none', () => 0.9)).toBe('shock');
    expect(analyzeDecision('noShock', 'none', () => 0.1)).toBe('noShock');
  });

  it('artifact during analysis reports motion', () => {
    expect(analyzeDecision('random', 'cpr')).toBe('motion');
    expect(analyzeDecision('shock', 'motion')).toBe('motion');
  });

  it('rhythm advisory table is still correct', () => {
    expect(rhythmAdvisory('vf_coarse')).toBe('shock');
    expect(rhythmAdvisory('vt_pulseless')).toBe('shock');
    expect(rhythmAdvisory('asystole')).toBe('noShock');
    expect(rhythmAdvisory('pea')).toBe('noShock');
  });

  it('charge time rises with energy and stays realistic', () => {
    expect(chargeTimeMs(50)).toBeLessThan(chargeTimeMs(360));
    expect(chargeTimeMs(360)).toBeLessThanOrEqual(8000);
    expect(chargeTimeMs(1)).toBeGreaterThanOrEqual(3000);
  });
});
