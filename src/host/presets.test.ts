import { describe, expect, it } from 'vitest';
import { rhythmInfo } from '../shared/rhythms';
import { BUILT_IN_PRESETS, presetFromScenario } from './presets';
import { ALL_VISIBLE, defaultScenario } from '../shared/scenario';

describe('built-in presets', () => {
  it('are the nine requested scenarios, in order', () => {
    expect(BUILT_IN_PRESETS.map((p) => p.name)).toEqual([
      'Healthy individual',
      'VSA',
      'Moderate asthma exacerbation',
      'Status asthmaticus',
      'COPD (in need of CPAP)',
      'Pneumonia',
      'Severely anxious patient',
      'Major bleed - Compensated shock',
      'Major bleed - Decompensated shock',
    ]);
  });

  it('keep vitals inside the instructor slider ranges and the rhythm HR range', () => {
    for (const p of BUILT_IN_PRESETS) {
      const v = p.body.vitals;
      const info = rhythmInfo(p.body.rhythm);
      expect(v.hr, p.name).toBeGreaterThanOrEqual(info.hrRange[0]);
      expect(v.hr, p.name).toBeLessThanOrEqual(info.hrRange[1]);
      expect(v.spo2, p.name).toBeGreaterThanOrEqual(50);
      expect(v.spo2, p.name).toBeLessThanOrEqual(100);
      expect(v.sys, p.name).toBeGreaterThanOrEqual(v.dia);
      expect(v.rr, p.name).toBeLessThanOrEqual(60);
      expect(v.temp, p.name).toBeGreaterThanOrEqual(30);
      expect(v.temp, p.name).toBeLessThanOrEqual(43);
    }
  });

  it('VSA is a pulseless shockable arrest', () => {
    const vsa = BUILT_IN_PRESETS.find((p) => p.id === 'vsa')!;
    expect(rhythmInfo(vsa.body.rhythm).hasPulse).toBe(false);
    expect(rhythmInfo(vsa.body.rhythm).shockable).toBe(true);
  });

  it('asthma and COPD use shark-fin capnography, the rest normal', () => {
    const fin = BUILT_IN_PRESETS.filter((p) => p.body.capnoShape === 'bronchospasm').map((p) => p.id);
    expect(fin).toEqual(['asthma-moderate', 'asthma-status', 'copd-cpap']);
  });

  it('never store procedures, built-in or saved', () => {
    for (const p of BUILT_IN_PRESETS) expect(p.body.visibility, p.name).toBeUndefined();
    const saved = presetFromScenario('mine', { ...defaultScenario(0), visibility: { ...ALL_VISIBLE } });
    expect(saved.body.visibility).toBeUndefined();
  });
});
