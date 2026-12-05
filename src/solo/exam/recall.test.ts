import { describe, expect, it } from 'vitest';
import { FACTS, type FactId } from '../../cases/catalog';
import { rowCorrect } from '../../cases/checkDirectives';
import { buildDebrief } from '../../cases/debrief';
import { DIRECTIVES, ITEMS } from '../../cases/directives';
import { fictionalLegBleed } from '../../cases/fixtures/fictionalLegBleed';
import { fictionalWheeze } from '../../cases/fixtures/fictionalWheeze';
import type { CaseFile, DirectiveAttempt } from '../../cases/types';
import { SOLO_ITEMS } from '../directiveForm';
import { drugBox, emptyRecall, matchIndication, presentFromText, readConditions, readContras, recallToAttempt } from './recall';
import { throughRecall } from './typedRecall';

const noHow = (a: DirectiveAttempt): DirectiveAttempt => ({ ...a, contraindications: a.contraindications.map(({ fact, present }) => ({ fact, present })) });

describe('Exam mode Directive check: reading typed answers', () => {
  it('recognises every indication by its wording, for every item', () => {
    for (const item of SOLO_ITEMS) {
      for (const c of DIRECTIVES[ITEMS[item].directive].indicationChoices) expect(matchIndication(item, c.label), `${item}: ${c.label}`).toMatchObject({ outcome: 'sure', keys: [c.id] });
      expect(matchIndication(item, 'not indicated')).toMatchObject({ outcome: 'sure', keys: ['none'] });
    }
  });

  it('reads indications in a student’s words', () => {
    expect(matchIndication('salbutamol', 'resp distress with wheezes').keys).toEqual(['bronchoconstriction']);
    expect(matchIndication('cpap', 'CHF with crackles').keys).toEqual(['cpap']);
    expect(matchIndication('cpap', 'COPD exacerbation in severe distress').keys).toEqual(['cpap']);
    expect(matchIndication('acetaminophen', 'pain 7/10 in the ankle').keys).toEqual(['pain']);
    expect(matchIndication('sga', 'cant ventilate with the bvm').keys).toEqual(['sga']);
    // another directive's indication is recognised, and is the wrong answer
    expect(matchIndication('ibuprofen', 'wheezing').keys).toEqual(['bronchoconstriction']);
    expect(matchIndication('salbutamol', 'banana').outcome).toBe('none');
  });

  it('recognises every contraindication in the catalog by its name', () => {
    const contras = new Set<FactId>(Object.values(ITEMS).flatMap((i) => i.contraindications));
    for (const f of contras)
      expect(
        readContras(FACTS[f]).chips.map((c) => c.concept),
        FACTS[f],
      ).toEqual([f]);
  });

  it('reads conditions with the values said, and several in one line', () => {
    const r = readConditions('RR 32, BP 148 systolic, sat 86, age 64, using accessory muscles');
    expect(r.chips.map((c) => [c.concept, c.value])).toEqual([
      ['rr', 32],
      ['sys', 148],
      ['spo2', 86],
      ['age', 64],
      ['accessory', undefined],
    ]);
    expect(r.unclear).toEqual([]);
  });

  it('reads "no…" as ruled out, ignoring the "no" when matching', () => {
    const r = readContras('no allergies, not on steroids, sitting upright, cooperative, airway patent, can swallow');
    expect(r.chips.map((c) => [c.concept, c.present])).toEqual([
      ['allergies', false],
      ['on_steroids', false],
      ['cant_sit_upright', false],
      ['cant_cooperate', false],
      ['unprotected_airway', false],
      ['cant_take_oral', false],
    ]);
    // naming one doesn't say whether it's there: the student picks
    expect(presentFromText('pneumothorax', 'pneumothorax')).toBeNull();
    expect(presentFromText('cant_sit_upright', 'unable to sit upright')).toBeNull();
    // "no trauma" could be two things, so it asks
    expect(readContras('no trauma').unclear[0].options).toHaveLength(2);
  });

  it('"no allergies" rules out every allergy, and a specific answer wins', () => {
    const f = emptyRecall('dexamethasone');
    f.contras = [...readContras('nkda').chips, { concept: 'allergy_steroids', text: 'steroid allergy', present: true }];
    f.indications = ['bronchoconstriction'];
    f.give = false;
    expect(recallToAttempt('dexamethasone', f).contraindications).toEqual([{ fact: 'allergy_steroids', present: true }]);
    const g = emptyRecall('salbutamol');
    g.contras = readContras('no allergies').chips;
    expect(recallToAttempt('salbutamol', g).contraindications).toEqual([{ fact: 'allergy_salbutamol', present: false }]);
  });

  it('leaves out what wasn’t mentioned, so it shows as not checked', () => {
    const f = emptyRecall('cpap');
    f.indications = ['cpap'];
    f.conditions = readConditions('RR 32').chips.map((c) => ({ ...c, met: true }));
    f.give = false;
    const a = recallToAttempt('cpap', f);
    expect(a.conditions).toEqual([{ id: 'rr28', met: true, value: 32 }]);
    expect(a.contraindications).toEqual([]);
  });

  it('offers the whole drug box, look-alikes included, for every drug', () => {
    const box = drugBox('salbutamol').map((x) => x.id);
    for (const item of SOLO_ITEMS) if (ITEMS[item].type === 'drug') expect(drugBox(item).map((x) => x.id)).toEqual(box);
    expect(box).toEqual(expect.arrayContaining(['ipratropium_neb', 'epi_0_1mg_ml', 'dex_4mg_ml', 'ibuprofen_200']));
    expect(box).not.toContain('ketorolac_30');
    expect(drugBox('cpap').map((x) => x.id)).toEqual(['cpap_mask']);
  });

  it.each([fictionalWheeze, fictionalLegBleed] as CaseFile[])('$id: every model-run Directive check typed in gives the same attempt and result', (file) => {
    const { events, variation = null } = file.selfTest.model;
    const typed = events.map((e) => {
      if (e.kind !== 'directive') return e;
      const { attempt, problems } = throughRecall(e.check);
      expect(problems).toEqual([]);
      expect(attempt).toEqual(noHow(e.check));
      return { ...e, check: attempt };
    });
    const d = buildDebrief(file, typed, variation);
    expect(d.directives.filter((r) => !rowCorrect(r))).toEqual([]);
    expect(d.targets.filter((t) => t.status === 'missed')).toEqual([]);
  });
});
