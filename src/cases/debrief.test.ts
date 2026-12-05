import { describe, expect, it } from 'vitest';
import { buildDebrief, caseUsesDirectives, targetUsesDirective } from './debrief';
import { fictionalLegBleed } from './fixtures/fictionalLegBleed';
import { fictionalWheeze } from './fixtures/fictionalWheeze';

describe('debrief without a Directive check screen', () => {
  it('finds the targets that need a Directive check', () => {
    const ids = fictionalWheeze.targets.filter(targetUsesDirective).map((t) => t.id);
    expect(ids).toEqual(['auscultate', 'allergies', 'salbutamol', 'reassess', 'never_cpap']);
    expect(caseUsesDirectives(fictionalWheeze)).toBe(true);
  });

  it('leaves those targets unscored instead of missed', () => {
    const events = fictionalWheeze.selfTest.mistakes.events.filter((e) => e.kind !== 'directive');
    const d = buildDebrief(fictionalWheeze, events, null, { directives: false });
    expect(d.notScored.map((t) => t.id)).toEqual(['auscultate', 'allergies', 'salbutamol', 'reassess', 'never_cpap']);
    expect(d.targets.map((t) => t.id)).not.toContain('salbutamol');
    expect(d.targets.find((t) => t.id === 'spo2')?.status).toBe('missed');
  });

  it('scores everything by default', () => {
    const d = buildDebrief(fictionalLegBleed, fictionalLegBleed.selfTest.model.events);
    expect(d.notScored).toEqual([]);
  });
});
