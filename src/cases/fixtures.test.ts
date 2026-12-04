import { describe, expect, it } from 'vitest';
import { buildDebrief } from './debrief';
import { fictionalLegBleed } from './fixtures/fictionalLegBleed';
import { fictionalWheeze } from './fixtures/fictionalWheeze';
import { checkCase, runSelfTest, validateShape } from './validate';

describe.each([fictionalWheeze, fictionalLegBleed])('fictional case $id', (c) => {
  it('has a valid shape', () => {
    expect(validateShape(c)).toEqual([]);
  });
  it('passes its model run and mistakes run', () => {
    expect(runSelfTest(c)).toEqual([]);
    expect(checkCase(c).ok).toBe(true);
  });
});

describe('debrief from the fictional cases', () => {
  it('lists missed critical targets first, then missed, then hit', () => {
    const d = buildDebrief(fictionalWheeze, fictionalWheeze.selfTest.mistakes.events);
    expect(d.targets[0]).toMatchObject({ id: 'never_cpap', status: 'missed', critical: true });
    const order = d.targets.map((t) => (t.status === 'missed' ? (t.critical ? 0 : 1) : 2));
    expect(order).toEqual([...order].sort());
    expect(d.targets.at(-1)).toMatchObject({ id: 'salbutamol', status: 'hit' });
  });

  it('flags CPAP in asthma as critical with the reason, and the assumed allergy check', () => {
    const d = buildDebrief(fictionalWheeze, fictionalWheeze.selfTest.mistakes.events);
    const cpap = d.directives.find((r) => r.item === 'cpap')!;
    expect(cpap.critical).toBe('CPAP given: asthma exacerbation is a contraindication');
    expect(d.critical).toContain('CPAP given: asthma exacerbation is a contraindication');
    const salb = d.directives.find((r) => r.item === 'salbutamol')!;
    expect(salb.critical).toBeNull();
    expect(salb.contraindications.notes).toEqual(['Allergy / sensitivity to salbutamol: assumed, not asked or checked']);
  });

  it('gives time details the way the debrief shows them', () => {
    const d = buildDebrief(fictionalWheeze, fictionalWheeze.selfTest.mistakes.events);
    expect(d.targets.find((t) => t.id === 'spo2')!.detail).toBe('1:40 (target 1:30)');
    expect(d.targets.find((t) => t.id === 'transport')!.detail).toBe('not done');
  });

  it('uses the variation: an anticoagulant becomes a second contraindication', () => {
    const d = buildDebrief(fictionalLegBleed, fictionalLegBleed.selfTest.mistakes.events, 'anticoag');
    const ibu = d.directives.find((r) => r.item === 'ibuprofen')!;
    expect(ibu.critical).toBe('Ibuprofen given: taking anticoagulants, active bleeding are contraindications');
    // without the variation, only the bleed
    const plain = buildDebrief(fictionalLegBleed, fictionalLegBleed.selfTest.mistakes.events);
    expect(plain.directives.find((r) => r.item === 'ibuprofen')!.critical).toBe('Ibuprofen given: active bleeding is a contraindication');
  });
});
