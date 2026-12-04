import { describe, expect, it } from 'vitest';
import { fictionalLegBleed } from './fixtures/fictionalLegBleed';
import { fictionalWheeze } from './fixtures/fictionalWheeze';
import type { CaseFile } from './types';
import { checkCase, runSelfTest, validateShape } from './validate';

const clone = (c: CaseFile) => JSON.parse(JSON.stringify(c)) as CaseFile & Record<string, unknown>;

describe('validateShape', () => {
  it('rejects ids that are not in the catalog', () => {
    const c = clone(fictionalWheeze);
    (c.answers as Record<string, string>).favourite_colour = 'Blue';
    (c.targets[0] as { event: unknown }).event = { do: 'teleport' };
    expect(validateShape(c)).toEqual(['answers.favourite_colour: unknown id', 'targets[0].event.do: "teleport" is not a known id']);
  });
  it('rejects a reference to a state that does not exist', () => {
    const c = clone(fictionalWheeze);
    c.rules[0].goTo = 'nowhere';
    expect(validateShape(c)).toContain('rules[0].goTo: no state "nowhere"');
  });
  it('needs every vital in the baseline state', () => {
    const c = clone(fictionalWheeze);
    delete c.states[0].vitals.temp;
    expect(validateShape(c)).toContain('states[0].vitals.temp: the baseline state must give every vital');
  });
  it('rejects unknown fields, so stray PDF content cannot ride along', () => {
    const c = clone(fictionalWheeze);
    c.equipment = ['BVM'];
    expect(validateShape(c)).toContain('equipment: unknown field');
  });
  it('rejects contact details anywhere in the file', () => {
    const c = clone(fictionalWheeze);
    c.teachingPoints.push('Questions? Email someone@example.com');
    expect(validateShape(c)).toEqual(['case.teachingPoints[1]: contains an email address; case files must not carry contact details']);
  });
  it('checks self-test references', () => {
    const c = clone(fictionalLegBleed);
    c.selfTest.mistakes.missed.push('no_such_target');
    c.selfTest.model.variation = 'nope';
    expect(validateShape(c)).toEqual(['selfTest.model.variation: no variation "nope"', 'selfTest.mistakes.missed: must list target ids']);
  });
  it('needs a case number', () => {
    expect(validateShape({ ...clone(fictionalWheeze), id: 'asthma' })).toContain('id: must be a case number like 1.12.1');
  });
});

describe('runSelfTest', () => {
  it('fails a case whose model run misses a target', () => {
    const c = clone(fictionalWheeze);
    c.selfTest.model.events = c.selfTest.model.events.filter((e) => !(e.kind === 'do' && e.id === 'transport'));
    expect(runSelfTest(c)).toEqual(['model run: missed "transport" (not done)']);
  });
  it('fails a case whose model run gets a Directive check wrong', () => {
    const c = clone(fictionalWheeze);
    c.selfTest.model.events = c.selfTest.model.events.filter((e) => !(e.kind === 'ask' && e.id === 'medications'));
    expect(runSelfTest(c)).toEqual(['model run: Dexamethasone at 160s not fully correct: Currently on PO or parenteral steroids: assumed, not asked or checked']);
  });
  it('fails a case whose mistakes run does not miss what it says', () => {
    const c = clone(fictionalWheeze);
    c.selfTest.mistakes.missed = ['spo2'];
    expect(runSelfTest(c)[0]).toMatch(/^mistakes run: missed \[allergies, auscultate, never_cpap, o2, reassess, spo2, transport\], expected \[spo2\]/);
  });
  it('needs a critical directive error in the mistakes run when the case uses directives', () => {
    const c = clone(fictionalWheeze);
    c.selfTest.mistakes.events = c.selfTest.mistakes.events.filter((e) => !(e.kind === 'directive' && e.check.item === 'cpap'));
    c.selfTest.mistakes.missed = c.selfTest.mistakes.missed.filter((id) => id !== 'never_cpap');
    c.selfTest.mistakes.critical = [];
    expect(runSelfTest(c)).toEqual(['mistakes run: the case uses a directive, so the mistakes run must include a critical directive error']);
  });
  it('fails a case where a target never applies in the model run', () => {
    const c = clone(fictionalLegBleed);
    c.targets.push({ id: 'suction_first', kind: 'order', label: 'Suction first', domain: 'procedural', first: { do: 'suction' }, then: { give: 'sga' } });
    expect(runSelfTest(c)).toContain(`model run: target "suction_first" didn't apply, so it wasn't tested`);
  });
});

describe('checkCase', () => {
  it('returns shape errors before running anything', () => {
    expect(checkCase(null)).toEqual({ ok: false, errors: ['case: must be an object'] });
  });
});
