import { describe, expect, it } from 'vitest';
import { buildDebrief } from '../cases/debrief';
import { fictionalLegBleed } from '../cases/fixtures/fictionalLegBleed';
import { fictionalWheeze } from '../cases/fixtures/fictionalWheeze';
import { rowCorrect } from '../cases/checkDirectives';
import { ITEMS } from '../cases/directives';
import type { CaseFile, DirectiveAttempt } from '../cases/types';
import { SoloEngine } from './engine';
import { attemptSummary, emptyForm, missingForSubmit, SOLO_ITEMS, toAttempt, unanswered, type DirectiveForm } from './directiveForm';

/** Fills the form the way a student would to give exactly this attempt. */
function fillForm(a: DirectiveAttempt): DirectiveForm {
  const f = emptyForm(a.item);
  f.indication = a.indication;
  for (const c of a.conditions) f.conditions[c.id] = { met: c.met, value: c.value != null ? String(c.value) : '' };
  for (const c of a.contraindications) f.contraindications[c.fact] = { present: c.present, how: c.how ?? '' };
  f.give = a.give;
  if (a.rights) {
    f.patient = a.rights.patient;
    f.formulation = a.rights.formulation;
    f.route = a.rights.route;
    if (a.rights.dose) {
      f.dose = String(a.rights.dose.value);
      f.unit = a.rights.dose.unit;
    }
  }
  return f;
}

const directiveChecks = (file: CaseFile) =>
  [...file.selfTest.model.events, ...file.selfTest.mistakes.events].flatMap((e) => (e.kind === 'directive' ? [e.check] : []));

describe('solo Directive check form', () => {
  it('leaves ketorolac out', () => {
    expect(SOLO_ITEMS).not.toContain('ketorolac');
    expect(SOLO_ITEMS).toEqual(['salbutamol', 'epinephrine', 'dexamethasone', 'cpap', 'sga', 'acetaminophen', 'ibuprofen']);
  });

  it('starts blank, with CPAP and SGA equipment picked', () => {
    const f = emptyForm('cpap');
    expect(f).toMatchObject({ indication: null, give: null, formulation: 'cpap_mask', route: 'mask', unit: 'cmH2O' });
    expect(Object.keys(f.conditions)).toEqual(['age18', 'rr28', 'sbp100', 'spo2']);
    expect(unanswered(f)).toBe(4 + ITEMS.cpap.contraindications.length);
    expect(emptyForm('sga')).toMatchObject({ formulation: 'sga_device', route: 'airway' });
    expect(emptyForm('salbutamol')).toMatchObject({ formulation: '', route: '' });
  });

  it('needs an indication and a decision, and for a give the drug, route and dose', () => {
    const f = emptyForm('salbutamol');
    expect(missingForSubmit('salbutamol', f)).toEqual(['indication', 'decision']);
    f.indication = 'bronchoconstriction';
    f.give = false;
    expect(missingForSubmit('salbutamol', f)).toEqual([]);
    f.give = true;
    expect(missingForSubmit('salbutamol', f)).toEqual(['drug', 'route', 'dose']);
    // SGA has no dose
    const s = emptyForm('sga');
    s.indication = 'sga';
    s.give = true;
    expect(missingForSubmit('sga', s)).toEqual([]);
  });

  it('leaves unanswered rows out, so the checker marks them', () => {
    const f = emptyForm('salbutamol');
    f.indication = 'bronchoconstriction';
    f.give = false;
    expect(toAttempt('salbutamol', f)).toEqual({ item: 'salbutamol', indication: 'bronchoconstriction', conditions: [], contraindications: [], give: false });
  });

  it.each([fictionalWheeze, fictionalLegBleed])('can give every Directive check in the self-tests of $id', (file) => {
    for (const a of directiveChecks(file)) {
      expect(SOLO_ITEMS).toContain(a.item);
      expect(toAttempt(a.item, fillForm(a))).toEqual(a);
    }
  });

  it('describes what was done, never whether it was right', () => {
    const give: DirectiveAttempt = { item: 'salbutamol', indication: 'decoy_pneumonia', conditions: [], contraindications: [], give: true, rights: { patient: false, formulation: 'salbutamol_mdi', route: 'MDI', dose: { value: 8, unit: 'puffs' } } };
    expect(attemptSummary(give)).toBe('Salbutamol given: 8 puffs MDI.');
    expect(attemptSummary({ ...give, give: false, rights: undefined })).toBe('Salbutamol withheld.');
    expect(attemptSummary({ item: 'cpap', indication: 'cpap', conditions: [], contraindications: [], give: true, rights: { patient: true, formulation: 'cpap_mask', route: 'mask', dose: { value: 5, unit: 'cmH2O' } } })).toBe(
      'CPAP applied at 5 cmH2O.',
    );
  });

  it('a check filled in from the form moves the patient and is scored in the debrief', () => {
    const e = new SoloEngine(fictionalWheeze);
    const model = fictionalWheeze.selfTest.model.events;
    // replay the model run's own actions; the engine writes the state changes
    for (const ev of model) {
      if (ev.kind === 'state' || ev.kind === 'end') continue;
      e.record(ev.kind === 'directive' ? { ...ev, check: toAttempt(ev.check.item, fillForm(ev.check)) } : ev);
    }
    expect(e.state.id).toBe('improving');
    e.record({ t: model.at(-1)!.t, kind: 'end' });
    const d = buildDebrief(fictionalWheeze, e.events);
    expect(d.targets.filter((t) => t.status === 'missed')).toEqual([]);
    expect(d.notScored).toEqual([]);
    expect(d.directives.length).toBeGreaterThan(0);
    expect(d.directives.every(rowCorrect)).toBe(true);
  });
});
