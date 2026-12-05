import { describe, expect, it } from 'vitest';
import { ACTIONS, ASSESSMENTS, QUESTIONS } from '../../cases/catalog';
import { SOLO_ITEMS } from '../directiveForm';
import { evaluate } from './evaluate';
import { matchLine, matchStep } from './match';
import { splitLine, toClause } from './normalize';
import { PHRASES, type IntentKey } from './phrases';
import { intentLabel } from './labels';
import { describeRunEvent } from '../timeline';
import type { CaseFile } from '../../cases/types';

describe('Exam mode clean-up', () => {
  it('turns shorthand, brands and spellings into one word', () => {
    expect(toClause('Put the pulse ox on').tokens).toEqual(['spo2']);
    expect(toClause('8 puffs of Ventolin').tokens).toEqual(['salbutamol']);
    expect(toClause('NRB at 15 L').tokens).toEqual(['nrb']);
  });

  it('reads numbers and units', () => {
    expect(toClause('NRB at 15 L').value).toEqual({ value: 15, unit: 'L/min' });
    expect(toClause('bump the CPAP to 7.5').value).toEqual({ value: 7.5 });
    expect(toClause('salbutamol eight puffs').value).toEqual({ value: 8, unit: 'puffs' });
    expect(toClause('attach the 3 lead').value).toBeUndefined();
  });

  it('spots negation', () => {
    expect(toClause("don't give salbutamol").negated).toBe(true);
    expect(toClause('hold off on the epi').negated).toBe(true);
    expect(toClause('is he not breathing').negated).toBe(false);
  });

  it('splits on and, then and commas, but keeps set phrases whole', () => {
    expect(splitLine('check airway and breathing, then NRB at 15')).toEqual(['check airway', 'breathing', 'NRB at 15']);
    expect(splitLine('lights and sirens to the hospital')).toEqual(['lights and sirens to the hospital']);
    expect(splitLine('check circulation, sensation and motor')).toEqual(['check circulation sensation and motor']);
  });
});

describe('Exam mode matching', () => {
  it('has phrases for every catalog step and every solo directive item', () => {
    const want: IntentKey[] = [
      ...Object.keys(ACTIONS).map((id) => `do:${id}` as IntentKey),
      ...Object.keys(ASSESSMENTS).map((id) => `assess:${id}` as IntentKey),
      ...Object.keys(QUESTIONS).map((id) => `ask:${id}` as IntentKey),
      ...SOLO_ITEMS.map((id) => `give:${id}` as IntentKey),
    ];
    expect(want.filter((k) => !PHRASES[k]?.length)).toEqual([]);
  });

  it('acts on a clear line, and never on a negated one', () => {
    expect(matchStep('apply a tourniquet to the thigh')).toMatchObject({ outcome: 'sure', intents: ['do:tourniquet'] });
    expect(matchStep("don't give salbutamol")).toMatchObject({ outcome: 'none', reason: 'negated' });
  });

  it('asks when two steps are equally likely', () => {
    const m = matchStep('what happened');
    expect(m.outcome).toBe('close');
    expect(m.intents).toEqual(expect.arrayContaining(['ask:chief_complaint', 'ask:events']));
  });

  it('runs each step of a line in order', () => {
    expect(matchLine('pads on and start compressions').map((m) => m.intents[0])).toEqual(['do:pads', 'do:cpr_start']);
  });

  it('keeps the value with its step', () => {
    expect(matchLine('NRB at 15 L')[0]).toMatchObject({ outcome: 'sure', intents: ['do:o2_nrb'], value: { value: 15, unit: 'L/min' } });
  });
});

/**
 * The accuracy targets from the plan. The held-out lines were written after tuning and are never
 * used to change the bank or the cut-offs.
 */
describe.each(['tuning', 'holdout'] as const)('Exam mode accuracy (%s lines)', (set) => {
  const e = evaluate(set);
  it('acts on the right step for at least 85% (tuning) / 90% (held out)', () => {
    expect(e.right / e.total).toBeGreaterThanOrEqual(set === 'holdout' ? 0.9 : 0.85);
  });
  it('acts on a wrong step for under 1%', () => {
    expect(e.wrong / e.total).toBeLessThan(0.01);
  });
  it('sends under 10% to "Did you mean"', () => {
    expect(e.close / e.total).toBeLessThan(0.1);
  });
  it('never acts on a line that means nothing, or on a negation', () => {
    expect(e.noMatchActed).toBe(0);
  });
});

describe('exam screen helpers', () => {
  it('splits a line at question marks, keeping each question', () => {
    expect(splitLine('any allergies? what happened?')).toEqual(['any allergies?', 'what happened?']);
  });
  it('labels every phrase-bank step in plain words', () => {
    for (const key of Object.keys(PHRASES)) {
      const label = intentLabel(key);
      expect(label).not.toBe(key);
      expect(label).not.toMatch(/undefined|:\w+_/);
    }
  });
  it('puts typed lines in the timeline', () => {
    const noFile = {} as CaseFile;
    expect(describeRunEvent({ t: 5, kind: 'said', text: 'any allergies', outcome: 'sure', intents: ['ask:allergies'] }, noFile)).toBe('You: "any allergies" → Ask: Allergies');
    expect(describeRunEvent({ t: 6, kind: 'said', text: 'banana phone', outcome: 'none', intents: [] }, noFile)).toMatch(/not understood/);
  });
});

describe('v2.1 phrases (Charles, 5 Dec)', () => {
  const sure = (line: string) => matchLine(line).map((m) => (m.outcome === 'sure' ? m.intents[0] : `${m.outcome}`));

  it('counts any way of introducing yourself as a noted step', () => {
    for (const l of ['introduce', 'I introduce myself to the patient', 'Hi, my name is Charles, I’m a paramedic', "hi I'm Sam with the paramedics", 'introducing myself and my partner'])
      expect(sure(l), l).toEqual(['do:introduce']);
    // asking for the patient's name is still a question
    expect(sure("what's your name")).toEqual(['ask:identity']);
  });

  it('takes a shock assessment as cap refill and skin, never CSM or the AED Shock', () => {
    for (const l of ['shock assessment', "I'm going to do a shock assessment", 'check for signs of shock', 'assess for shock', 'is he in shock', 'skin and cap refill', 'cap refill and skin colour'])
      expect(sure(l), l).toEqual(['assess:shock']);
    expect(sure('deliver a shock')).toEqual(['do:shock']);
    expect(sure('CSM')).toEqual(['assess:csm']);
  });

  it('takes a rapid body survey as the life-threat sweep, not a head-to-toe', () => {
    for (const l of ['rapid body survey', 'rapid body check', 'life threat assessment', 'check for life threats', 'any life threats?', 'look for life threatening bleeding', 'quick body sweep'])
      expect(sure(l), l).toEqual(['assess:life_threats']);
    for (const l of ['head to toe', 'secondary survey', 'rapid trauma assessment']) expect(sure(l), l).toEqual(['assess:head_to_toe']);
  });

  it('splits them out of a longer primary survey line', () => {
    expect(sure('check airway, breathing, rapid body survey then shock assessment')).toEqual(['assess:airway', 'assess:breathing', 'assess:life_threats', 'assess:shock']);
  });
});

describe('solo tips phrase list', () => {
  it('lists only phrases the app acts on', async () => {
    const { PHRASE_GROUPS } = await import('../SoloTips');
    for (const [, phrases] of PHRASE_GROUPS)
      for (const p of phrases)
        for (const alt of p.replace(/\s*\(.*\)$/, '').split(' / ')) {
          const m = matchLine(alt);
          expect(m.every((x) => x.outcome === 'sure'), `${alt}: ${m.map((x) => x.outcome + ' ' + x.intents.join('|')).join(', ')}`).toBe(true);
        }
  });
});

describe('v2.2 fixes (Charles, 5 Dec)', () => {
  const sure = (line: string) => matchLine(line).map((m) => (m.outcome === 'sure' ? m.intents[0] : m.outcome));
  it('takes "rapid body" and other short forms as the rapid body survey', () => {
    for (const l of ['rapid body', 'rapid primary', 'body survey', 'life threat']) expect(sure(l), l).toEqual(['assess:life_threats']);
    expect(sure('rapid transport')).toEqual(['do:transport']);
  });
  it('plain "O2" is oxygen applied, with no device assumed', () => {
    for (const l of ['O2', 'oxygen', 'give O2', 'put her on oxygen', 'apply oxygen at 15 litres']) expect(sure(l), l).toEqual(['do:o2']);
    expect(sure('NRB at 15')).toEqual(['do:o2_nrb']);
    expect(sure('apply O2 by non rebreather')).toEqual(['do:o2_nrb']);
    expect(sure('apply O2 by nasal cannula')).toEqual(['do:o2_nc']);
  });
});
