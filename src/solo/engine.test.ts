import { describe, expect, it } from 'vitest';
import { fictionalLegBleed } from '../cases/fixtures/fictionalLegBleed';
import { fictionalWheeze } from '../cases/fixtures/fictionalWheeze';
import { RunView, resolveCase } from '../cases/runView';
import type { RunEvent } from '../cases/types';
import { buildDebrief } from '../cases/debrief';
import { dueHint, SoloEngine } from './engine';
import { pickRandom, pickVariation, searchCases } from './picker';
import { caseKey, compareCaseIds, packForUpload, parseCourseCases } from '../cases/course';

describe('SoloEngine rules', () => {
  it('moves to the state a rule names when its event happens', () => {
    const e = new SoloEngine(fictionalLegBleed);
    expect(e.record({ t: 10, kind: 'do', id: 'direct_pressure' })).toEqual([]);
    const [tr] = e.record({ t: 30, kind: 'do', id: 'tourniquet' });
    expect(tr).toMatchObject({ t: 30, to: { id: 'controlled' }, overSec: 60 });
    expect(e.state.id).toBe('controlled');
    expect(e.events.at(-1)).toEqual({ t: 30, kind: 'state', id: 'controlled' });
    // the "not by 120 s" rule no longer fires
    expect(e.tick(200).transitions).toEqual([]);
  });

  it('fires "not done by" rules on the clock, once', () => {
    const e = new SoloEngine(fictionalLegBleed);
    expect(e.tick(119).transitions).toEqual([]);
    expect(e.tick(120).transitions.map((t) => t.to.id)).toEqual(['shock']);
    expect(e.tick(121).transitions).toEqual([]);
    expect(e.targetVitals()).toMatchObject({ hr: 138, sys: 82, spo2: 97 });
    // a late tourniquet still controls the bleed
    expect(e.record({ t: 150, kind: 'do', id: 'tourniquet' }).map((t) => t.to.id)).toEqual(['controlled']);
  });

  it('respects inStates', () => {
    const e = new SoloEngine(fictionalWheeze);
    e.tick(300); // untreated → worse
    expect(e.state.id).toBe('worse');
    const salb = { item: 'salbutamol' as const, indication: 'bronchoconstriction', conditions: [], contraindications: [], give: true };
    expect(e.record({ t: 310, kind: 'directive', check: salb }).map((t) => t.to.id)).toEqual(['improving']);
  });

  it('shows timed updates once', () => {
    const e = new SoloEngine({ ...fictionalLegBleed, updates: [{ atSec: 60, text: 'A bystander offers to help.' }] });
    expect(e.tick(59).updates).toEqual([]);
    expect(e.tick(60).updates).toEqual([{ t: 60, kind: 'update', title: 'Update', text: 'A bystander offers to help.' }]);
    expect(e.tick(61).updates).toEqual([]);
  });

  it('answers questions and exam steps from the case, the state and the variation', () => {
    const e = new SoloEngine(fictionalLegBleed, 'anticoag');
    expect(e.answer('medications')).toBe('A blood thinner for an irregular heartbeat.');
    expect(e.answer('fever')).toBe('Nothing to add.');
    const v = e.targetVitals();
    expect(e.finding('wound', v, true)).toBe('Deep laceration to the right thigh, bleeding steadily.');
    expect(e.finding('pulse', v, true)).toBe('Pulse 112/min.');
    expect(e.finding('pulse', v, false)).toBe('No palpable pulse.');
    expect(e.finding('pupils', v, true)).toBe('Nothing abnormal found.');
  });
});

describe('hints', () => {
  it('names a time target once its time has passed', () => {
    const run = (evs: RunEvent[]) => new RunView(resolveCase(fictionalLegBleed), evs);
    expect(dueHint(fictionalLegBleed.targets, run([]), 80)).toBeNull();
    expect(dueHint(fictionalLegBleed.targets, run([]), 91)).toBe('Tourniquet applied');
    expect(dueHint(fictionalLegBleed.targets, run([{ t: 50, kind: 'do', id: 'tourniquet' }]), 91)).toBeNull();
  });
});

describe('picking a case', () => {
  const cases = [fictionalWheeze, fictionalLegBleed];
  it('filters by category', () => {
    expect(pickRandom(cases, [], 'trauma', () => 0)?.id).toBe('9.9.2');
    expect(pickRandom(cases, [], 'cardiac')).toBeNull();
  });
  it('avoids recent cases while it can', () => {
    expect(pickRandom(cases, ['9.9.1'], undefined, () => 0)?.id).toBe('9.9.2');
    expect(pickRandom(cases, ['9.9.2'], undefined, () => 0)?.id).toBe('9.9.1');
    // both recent: avoid only the most recent
    expect(pickRandom(cases, ['9.9.2', '9.9.1'], undefined, () => 0)?.id).toBe('9.9.1');
  });
  it('picks a variation or the plain case', () => {
    expect(pickVariation(fictionalLegBleed, () => 0)).toBeNull();
    expect(pickVariation(fictionalLegBleed, () => 0.99)).toBe('anticoag');
    expect(pickVariation(fictionalWheeze, () => 0.99)).toBeNull();
  });
  it('searches by number or title', () => {
    expect(searchCases(cases, '9.9.2').map((c) => c.id)).toEqual(['9.9.2']);
    expect(searchCases(cases, 'GYM').map((c) => c.id)).toEqual(['9.9.1']);
    expect(searchCases(cases, '  ')).toHaveLength(2);
  });
});

describe('course cases', () => {
  it('packs cases for upload without their self-tests, keyed without dots', () => {
    const packed = packForUpload([fictionalWheeze]);
    expect(Object.keys(packed)).toEqual(['9-9-1']);
    expect('selfTest' in packed['9-9-1']).toBe(false);
    expect(caseKey('1.12.1')).toBe('1-12-1');
  });
  it('loads what the database returns, restoring the empty lists it drops', () => {
    const packed = JSON.parse(JSON.stringify(packForUpload([fictionalLegBleed, fictionalWheeze]))) as Record<string, Record<string, unknown>>;
    delete packed['9-9-2'].rules; // as if the database had dropped an empty list
    const { cases, rejected } = parseCourseCases(packed);
    expect(rejected).toEqual([]);
    expect(cases.map((c) => c.id)).toEqual(['9.9.1', '9.9.2']);
    expect(cases[1].rules).toEqual([]);
  });
  it('leaves out a broken case and says why', () => {
    const packed = JSON.parse(JSON.stringify(packForUpload([fictionalWheeze]))) as Record<string, Record<string, unknown>>;
    packed['9-9-1'].category = 'cardio';
    const { cases, rejected } = parseCourseCases(packed);
    expect(cases).toEqual([]);
    expect(rejected[0].errors[0]).toMatch(/^category/);
  });
  it('sorts case numbers numerically', () => {
    expect(['1.11.2', '1.2.2', '1.9.1'].sort(compareCaseIds)).toEqual(['1.2.2', '1.9.1', '1.11.2']);
  });
});

describe('monitor events', () => {
  it('turns the monitor log into run events', async () => {
    const { fromMonitorEvent } = await import('./timeline');
    expect(fromMonitorEvent({ type: 'analyze', detail: 'Analyze pressed' }, 5)).toEqual({ t: 5, kind: 'do', id: 'analyze' });
    expect(fromMonitorEvent({ type: 'analysis', detail: 'Shock advised' }, 12)).toEqual({ t: 12, kind: 'prompt', id: 'shock_advised' });
    expect(fromMonitorEvent({ type: 'shock', detail: 'Shock 1 delivered at 200 J' }, 20)).toEqual({ t: 20, kind: 'do', id: 'shock' });
    expect(fromMonitorEvent({ type: 'cpr', detail: 'CPR prompted - 2:00 timer started' }, 21)).toEqual({ t: 21, kind: 'prompt', id: 'begin_cpr' });
    expect(fromMonitorEvent({ type: 'nibp', detail: 'NIBP 132/84 (100)' }, 30)).toEqual({ t: 30, kind: 'measure', vital: 'sys', value: 132 });
    expect(fromMonitorEvent({ type: 'nibp', detail: 'NIBP started' }, 30)).toBeNull();
    expect(fromMonitorEvent({ type: 'charge', detail: 'Charging to 200 J' }, 30)).toBeNull();
  });
});

describe('v2.1 exam steps', () => {
  const vitals = { hr: 110, spo2: 97, sys: 110, dia: 70, rr: 20, etco2: 35, temp: 36.6 };
  it('a shock assessment shows the skin and the cap refill, and counts as the skin check', () => {
    const e = new SoloEngine(fictionalLegBleed);
    expect(e.finding('shock', vitals, true)).toBe('Skin: Pale and cool. Cap refill: Over 2 seconds.');
    e.record({ t: 5, kind: 'assess', id: 'shock' });
    const run = new RunView(e.c, e.events);
    expect(run.find({ assess: 'skin' })).toBeGreaterThanOrEqual(0);
    expect(run.find({ assess: 'csm' })).toBe(-1);
    expect(run.revealedBefore(['assess:skin'], 99)).toBe(true);
  });
  it('a rapid body survey shows only the life threats, and follows the patient state', () => {
    const e = new SoloEngine(fictionalLegBleed);
    expect(e.finding('life_threats', vitals, true)).toBe('Right thigh: deep laceration, bleeding steadily.');
    e.record({ t: 30, kind: 'do', id: 'tourniquet' });
    expect(e.finding('life_threats', vitals, true)).toBe('Right thigh: tourniquet on, bleeding controlled.');
    const run = new RunView(e.c, [{ t: 5, kind: 'assess', id: 'life_threats' }]);
    expect(run.find({ assess: 'head_to_toe' })).toBe(-1);
  });
  it('says "no life threats" when the case lists none', () => {
    const e = new SoloEngine(fictionalWheeze);
    expect(e.finding('life_threats', vitals, true)).toBe('No life threats found.');
  });
});

describe('oxygen', () => {
  const o2 = { anyOf: [{ do: 'o2_nrb' as const }, { do: 'o2_nc' as const }] };
  it('plain oxygen still makes the patient respond (rules)', () => {
    const run = new RunView(resolveCase(fictionalWheeze, null), [{ t: 10, kind: 'do', id: 'o2' }]);
    expect(run.find(o2)).toBe(0);
    expect(run.revealedBefore(['do:o2_nrb'], 5)).toBe(true);
  });
  const debriefO2 = (events: RunEvent[]) => buildDebrief(fictionalWheeze, events).targets.find((t) => t.id === 'o2')!;
  it('counts separate lines ("O2", "15 L", "non-rebreather") as one, from the first', () => {
    const r = debriefO2([
      { t: 10, kind: 'do', id: 'o2' },
      { t: 20, kind: 'do', id: 'o2', value: 15 },
      { t: 30, kind: 'do', id: 'o2_nrb' },
    ]);
    expect(r.status).toBe('hit');
    expect(r.detail).toContain('0:10');
    expect(debriefO2([{ t: 12, kind: 'do', id: 'o2_nrb', value: 15 }]).status).toBe('hit');
  });
  it('misses without a device or a flow, or with a flow out of range, and says why', () => {
    expect(debriefO2([{ t: 10, kind: 'do', id: 'o2' }])).toMatchObject({ status: 'missed', detail: 'oxygen applied, but no device or flow named' });
    expect(debriefO2([{ t: 10, kind: 'do', id: 'o2', value: 15 }])).toMatchObject({ status: 'missed', detail: 'oxygen at 15 L/min, but no device named' });
    expect(debriefO2([{ t: 10, kind: 'do', id: 'o2_nrb' }])).toMatchObject({ status: 'missed', detail: 'O2 by non-rebreather, but no flow rate given' });
    expect(debriefO2([{ t: 10, kind: 'do', id: 'o2_nc', value: 8 }])).toMatchObject({ status: 'missed', detail: 'O2 by nasal cannula at 8 L/min (should be 1 to 6 L/min)' });
    expect(debriefO2([{ t: 10, kind: 'do', id: 'o2_nrb', value: 6 }]).status).toBe('missed');
  });
  it('takes every device in its range: nasal cannula, simple face mask, NRB, BVM at 15', () => {
    for (const [id, ok, bad] of [
      ['o2_nc', [1, 6], [0.5, 7]],
      ['o2_sfm', [6, 10], [5, 11]],
      ['o2_nrb', [10, 15], [9, 16]],
      ['bvm', [15], [10]],
    ] as const) {
      for (const v of ok) expect(debriefO2([{ t: 10, kind: 'do', id, value: v }]).status, `${id} ${v}`).toBe('hit');
      for (const v of bad) expect(debriefO2([{ t: 10, kind: 'do', id, value: v }]).status, `${id} ${v}`).toBe('missed');
    }
    // a BVM without a flow is ventilation, not oxygen
    expect(debriefO2([{ t: 10, kind: 'do', id: 'bvm' }]).status).toBe('missed');
  });
  it('a wrong flow put right later counts; "O2 stopped" starts a new one', () => {
    expect(debriefO2([{ t: 10, kind: 'do', id: 'o2_nc', value: 10 }, { t: 40, kind: 'do', id: 'o2_nrb' }]).status).toBe('hit');
    expect(debriefO2([{ t: 10, kind: 'do', id: 'o2_nrb' }, { t: 20, kind: 'do', id: 'o2_stop' }, { t: 30, kind: 'do', id: 'o2', value: 15 }]).status).toBe('missed');
  });
});

describe('any pain?', () => {
  it('a case with pain repeats its signs and symptoms; one without says there is none', () => {
    const bleed = new SoloEngine({ ...fictionalLegBleed, answers: { ...fictionalLegBleed.answers, symptoms: 'My leg is throbbing.' } });
    expect(bleed.answer('pain')).toBe('My leg is throbbing.');
    expect(new SoloEngine(fictionalWheeze).answer('pain')).toBe('No pain indicated.');
  });
});
