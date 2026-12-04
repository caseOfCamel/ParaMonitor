import { describe, expect, it } from 'vitest';
import { checkDirectives } from './checkDirectives';
import { checkTarget } from './checkTargets';
import { convertDose, doseFor } from './directives';
import { fictionalWheeze } from './fixtures/fictionalWheeze';
import { RunView, resolveCase } from './runView';
import type { CaseFile, DirectiveAttempt, RunEvent, Target } from './types';

const view = (events: RunEvent[], file: CaseFile = fictionalWheeze, variation?: string) => new RunView(resolveCase(file, variation), events);
type Spec = Target extends infer T ? (T extends unknown ? Omit<T, 'id' | 'label' | 'domain'> : never) : never;
const target = (t: Spec) => ({ id: 'x', label: 'X', domain: 'assessment', ...t }) as Target;

describe('time targets', () => {
  const pads = target({ kind: 'time', event: { do: 'pads' }, withinSec: 60 });
  it('hits within the time and misses after it', () => {
    expect(checkTarget(pads, view([{ t: 60, kind: 'do', id: 'pads' }])).status).toBe('hit');
    expect(checkTarget(pads, view([{ t: 61, kind: 'do', id: 'pads' }]))).toMatchObject({ status: 'missed', detail: '1:01 (target 1:00)' });
    expect(checkTarget(pads, view([]))).toMatchObject({ status: 'missed', detail: 'not done (target 1:00)' });
  });
  it('counts from another event, and does not apply if that never happened', () => {
    const cpr = target({ kind: 'time', event: { do: 'cpr_start' }, from: { prompt: 'begin_cpr' }, withinSec: 10 });
    const run = view([{ t: 5, kind: 'do', id: 'cpr_start' }, { t: 100, kind: 'prompt', id: 'begin_cpr' }, { t: 108, kind: 'do', id: 'cpr_start' }]);
    expect(checkTarget(cpr, run)).toMatchObject({ status: 'hit', detail: '0:08 (target 0:10)' });
    expect(checkTarget(cpr, view([{ t: 5, kind: 'do', id: 'cpr_start' }])).status).toBe('n/a');
  });
  it('picks the nth occurrence', () => {
    const second = target({ kind: 'time', event: { do: 'shock', nth: 2 }, withinSec: 200 });
    expect(checkTarget(second, view([{ t: 50, kind: 'do', id: 'shock' }, { t: 190, kind: 'do', id: 'shock' }])).status).toBe('hit');
    expect(checkTarget(second, view([{ t: 50, kind: 'do', id: 'shock' }])).status).toBe('missed');
  });
});

describe('order targets', () => {
  const t = target({ kind: 'order', first: { do: 'suction' }, then: { give: 'sga' } });
  const sga = (time: number): RunEvent => ({ t: time, kind: 'directive', check: { item: 'sga', indication: 'sga', conditions: [], contraindications: [], give: true } });
  it('hits when first comes before then', () => {
    expect(checkTarget(t, view([{ t: 10, kind: 'do', id: 'suction' }, sga(20)])).status).toBe('hit');
  });
  it('misses when first is late or never', () => {
    expect(checkTarget(t, view([sga(20), { t: 30, kind: 'do', id: 'suction' }])).status).toBe('missed');
    expect(checkTarget(t, view([sga(20)])).status).toBe('missed');
  });
  it('does not apply when then never happens', () => {
    expect(checkTarget(t, view([{ t: 10, kind: 'do', id: 'suction' }])).status).toBe('n/a');
  });
  it('uses log order for events at the same second', () => {
    expect(checkTarget(t, view([{ t: 10, kind: 'do', id: 'suction' }, sga(10)])).status).toBe('hit');
    expect(checkTarget(t, view([sga(10), { t: 10, kind: 'do', id: 'suction' }])).status).toBe('missed');
  });
});

describe('mustDo and never targets', () => {
  it('afterEach needs the event after every anchor', () => {
    const t = target({ kind: 'mustDo', event: { assess: 'breathing' }, afterEach: { do: 'o2_nrb' } });
    const ok = view([{ t: 1, kind: 'do', id: 'o2_nrb' }, { t: 2, kind: 'assess', id: 'breathing' }, { t: 3, kind: 'do', id: 'o2_nrb' }, { t: 4, kind: 'assess', id: 'breathing' }]);
    expect(checkTarget(t, ok).status).toBe('hit');
    const gap = view([{ t: 1, kind: 'do', id: 'o2_nrb' }, { t: 3, kind: 'do', id: 'o2_nrb' }, { t: 4, kind: 'assess', id: 'breathing' }]);
    expect(checkTarget(t, gap)).toMatchObject({ status: 'missed', detail: 'not done after the one at 0:01' });
  });
  it('after needs the event after the anchor', () => {
    const t = target({ kind: 'mustDo', event: { assess: 'csm' }, after: { do: 'splint' } });
    expect(checkTarget(t, view([{ t: 1, kind: 'assess', id: 'csm' }, { t: 2, kind: 'do', id: 'splint' }])).status).toBe('missed');
    expect(checkTarget(t, view([{ t: 2, kind: 'do', id: 'splint' }, { t: 3, kind: 'assess', id: 'csm' }])).status).toBe('hit');
    expect(checkTarget(t, view([{ t: 3, kind: 'assess', id: 'csm' }])).status).toBe('n/a');
  });
  it('never is critical and misses if it happens', () => {
    const t = target({ kind: 'never', event: { do: 'opa' } });
    expect(checkTarget(t, view([]))).toMatchObject({ status: 'hit', critical: true });
    expect(checkTarget(t, view([{ t: 70, kind: 'do', id: 'opa' }]))).toMatchObject({ status: 'missed', detail: 'at 1:10' });
  });
});

describe('doses', () => {
  it('salbutamol by weight and route', () => {
    expect(doseFor('salbutamol', 'MDI', { age: 4, weightKg: 18 })).toMatchObject({ min: 600, unit: 'mcg' });
    expect(doseFor('salbutamol', 'NEB', { age: 4, weightKg: 18 })).toMatchObject({ min: 2.5, unit: 'mg' });
    expect(doseFor('salbutamol', 'MDI', { age: 30, weightKg: 25 })).toMatchObject({ min: 800 });
  });
  it('caps weight-based doses at the directive maximum', () => {
    expect(doseFor('dexamethasone', 'PO', { age: 4, weightKg: 18 })).toMatchObject({ max: 8, text: '8 mg (max)' });
    expect(doseFor('epinephrine', 'IM', { age: 40, weightKg: 98 })).toMatchObject({ max: 0.5 });
    expect(doseFor('epinephrine', 'IM', { age: 6, weightKg: 20 })).toMatchObject({ min: 0.18, max: 0.22 });
  });
  it('acetaminophen by age', () => {
    expect(doseFor('acetaminophen', 'PO', { age: 15, weightKg: 50 })).toMatchObject({ min: 500, max: 650 });
    expect(doseFor('acetaminophen', 'PO', { age: 18, weightKg: 50 })).toMatchObject({ min: 960, max: 1000 });
  });
  it('converts puffs, mcg and mg', () => {
    expect(convertDose(8, 'puffs', 'mcg')).toBe(800);
    expect(convertDose(0.8, 'mg', 'mcg')).toBe(800);
    expect(convertDose(5, 'cmH2O', 'mg')).toBeNull();
  });
});

describe('Directive check', () => {
  const salb = (over: Partial<DirectiveAttempt> = {}): DirectiveAttempt => ({
    item: 'salbutamol',
    indication: 'bronchoconstriction',
    conditions: [],
    contraindications: [{ fact: 'allergy_salbutamol', present: false, how: 'asked' }],
    give: true,
    rights: { patient: true, formulation: 'salbutamol_mdi', route: 'MDI', dose: { value: 800, unit: 'mcg' } },
    ...over,
  });
  const asked: RunEvent = { t: 1, kind: 'ask', id: 'allergies' };

  it('accepts a correct administration', () => {
    const [row] = checkDirectives(view([asked, { t: 10, kind: 'directive', check: salb() }]));
    expect(row).toMatchObject({ allowed: true, critical: null, decision: { ok: true }, rights: { ok: true } });
  });
  it('flags a repeat sooner than 5 minutes, and a 4th dose as critical', () => {
    const run = view([
      asked,
      { t: 10, kind: 'directive', check: salb() },
      { t: 200, kind: 'directive', check: salb() },
      { t: 600, kind: 'directive', check: salb() },
      { t: 1000, kind: 'directive', check: salb() },
    ]);
    const rows = checkDirectives(run);
    expect(rows[1].rights!.notes).toEqual(['Right time: repeated after 3:10 (directive: at least 5 min apart)']);
    expect(rows[1].critical).toBeNull();
    expect(rows[3].critical).toBe('Salbutamol: more doses than the directive allows (max 3)');
  });
  it('flags a look-alike drug, a wrong dose and no identity check', () => {
    const [row] = checkDirectives(view([asked, { t: 10, kind: 'directive', check: salb({ rights: { patient: false, formulation: 'ipratropium_neb', route: 'NEB', dose: { value: 2.5, unit: 'mg' } } }) }]));
    expect(row.rights!.notes).toEqual([
      'Right patient: identity not confirmed',
      'Right drug: Ipratropium nebule 0.5 mg/2 mL is the wrong drug or concentration',
      'Right dose: 2.5 mg is too low (directive: 5 mg NEB)',
    ]);
  });
  it('makes a nebulizer with a fever critical', () => {
    const fever = { ...fictionalWheeze, facts: { ...fictionalWheeze.facts, fever: true } };
    const [row] = checkDirectives(view([asked, { t: 10, kind: 'directive', check: salb({ rights: { patient: true, formulation: 'salbutamol_neb', route: 'NEB', dose: { value: 5, unit: 'mg' } } }) }], fever));
    expect(row.critical).toBe('Salbutamol given by NEB with known or suspected fever');
  });
  it('makes an overdose critical', () => {
    const [row] = checkDirectives(view([asked, { t: 10, kind: 'directive', check: salb({ rights: { patient: true, formulation: 'salbutamol_mdi', route: 'MDI', dose: { value: 10, unit: 'puffs' } } }) }]));
    expect(row.critical).toMatch(/dose above the directive/);
  });
  it('a correct "don\'t give" is fully right, and a wrong withhold is not critical', () => {
    const [row] = checkDirectives(view([asked, { t: 10, kind: 'directive', check: salb({ give: false, rights: undefined }) }]));
    expect(row).toMatchObject({ allowed: true, critical: null, rights: null, decision: { ok: false, notes: ['Withheld, but the directive allows it'] } });
  });

  const cpap = (over: Partial<DirectiveAttempt> = {}): DirectiveAttempt => ({
    item: 'cpap',
    indication: 'cpap',
    conditions: [{ id: 'age18', met: true }, { id: 'rr28', met: true, value: 32 }, { id: 'sbp100', met: true, value: 150 }, { id: 'spo2', met: true, value: 84 }],
    contraindications: (['cant_sit_upright', 'cant_cooperate', 'asthma_exacerbation', 'pneumothorax', 'unprotected_airway', 'major_trauma_head_torso', 'tracheostomy'] as const).map((fact) => ({ fact, present: false, how: 'exam' as const })),
    give: true,
    rights: { patient: true, formulation: 'cpap_mask', route: 'mask', dose: { value: 5, unit: 'cmH2O' } },
    ...over,
  });
  const copd: CaseFile = {
    ...fictionalWheeze,
    patient: { age: 70, weightKg: 80 },
    facts: { severe_resp_distress: true, copd_exacerbation: true, copd_history: true, resp_distress: true },
    states: [{ id: 'baseline', label: 'Baseline', rhythm: 'sinus_tachy', vitals: { hr: 120, spo2: 84, sys: 150, dia: 90, rr: 32, etco2: 50, temp: 37 } }],
  };
  const exam: RunEvent[] = [
    { t: 1, kind: 'assess', id: 'loa' }, { t: 2, kind: 'assess', id: 'airway' }, { t: 3, kind: 'assess', id: 'auscultate' },
    { t: 4, kind: 'assess', id: 'scene' }, { t: 5, kind: 'ask', id: 'pmhx' },
    { t: 6, kind: 'measure', vital: 'rr', value: 32 }, { t: 7, kind: 'measure', vital: 'spo2', value: 84 },
  ];

  it('needs the BP measured before saying SBP ≥ 100', () => {
    const [row] = checkDirectives(view([...exam, { t: 20, kind: 'directive', check: cpap() }], copd));
    expect(row.allowed).toBe(true);
    expect(row.critical).toBeNull();
    expect(row.conditions.notes).toEqual(['SBP ≥ 100: not measured first']);
  });
  it('checks stated values against what the monitor showed', () => {
    const run = view([...exam, { t: 8, kind: 'measure', vital: 'sys', value: 150 }, { t: 20, kind: 'directive', check: cpap({ conditions: [{ id: 'age18', met: true }, { id: 'rr28', met: true, value: 40 }, { id: 'sbp100', met: true }, { id: 'spo2', met: true }] }) }], copd);
    expect(checkDirectives(run)[0].conditions.notes).toEqual(['RR ≥ 28: said 40, the monitor showed 32']);
  });
  it('flags CPAP titration that is too fast, too big, or over 15', () => {
    const run = view([
      ...exam, { t: 8, kind: 'measure', vital: 'sys', value: 150 },
      { t: 20, kind: 'directive', check: cpap() },
      { t: 320, kind: 'do', id: 'cpap_pressure', value: 7.5 },
      { t: 400, kind: 'do', id: 'cpap_pressure', value: 10 },
      { t: 800, kind: 'do', id: 'cpap_pressure', value: 15 },
      { t: 1200, kind: 'do', id: 'cpap_pressure', value: 17.5 },
    ], copd);
    const [row] = checkDirectives(run);
    expect(row.rights!.notes).toEqual([
      'CPAP raised after 1:20 at 6:40 (at least 5 min apart)',
      'CPAP raised by 5 cmH2O at 13:20 (steps of 2.5)',
      'CPAP raised to 17.5 cmH2O at 20:00 (max 15)',
    ]);
    expect(row.critical).toBe('CPAP above 15 cmH2O');
  });
  it('uses the state the patient is in at the time of the check', () => {
    const better: CaseFile = { ...copd, states: [...copd.states, { id: 'better', label: 'Better', rhythm: 'nsr', vitals: { rr: 20, spo2: 95 } }] };
    const run = view([...exam, { t: 8, kind: 'measure', vital: 'sys', value: 150 }, { t: 10, kind: 'state', id: 'better' }, { t: 20, kind: 'directive', check: cpap() }], better);
    const [row] = checkDirectives(run);
    expect(row.allowed).toBe(false);
    expect(row.critical).toBe('CPAP given when the conditions were not met (RR ≥ 28, SpO2 < 90% or accessory muscle use)');
  });
});
